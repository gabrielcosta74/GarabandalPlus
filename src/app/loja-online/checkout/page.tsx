"use client";

import { useSiteLocale } from '../../../contexts/LocaleContext';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { CartItem, Product, loadCart, saveCart } from '../data';
import { supabaseBrowser } from '../../../lib/supabase-browser';
import { applyMemberDiscount, isActiveMember, MEMBER_DISCOUNT_RATE } from '../../../lib/store-discounts';
import { REDUNIQ_SOLUTIONS, UNIFIED_ONLINE_PAYMENT_OPTIONS } from '../../../lib/payment-options';
import {
  formatPostalCode,
  getPostalInputMode,
  getPostalInvalidMessage,
  listCountryOptions,
  normalizePhone,
  resolveCountryMeta,
  validatePostalCode,
  withCountryPrefix,
} from '../../../lib/country-utils';
import { getShippingCost, getShippingOrigin, isPhysicalShippingAllowed } from '../../../lib/shipping-rules';
import { Check, ChevronLeft, Loader2, ShieldCheck, ShoppingBag } from 'lucide-react';
import { useLocale } from '../../../contexts/LocaleContext';
import { getStoreHomePath } from '../../../lib/store-i18n';
import { captureStoreEvent, getAnalyticsRequestContext } from '../../../lib/analytics';
import { applyStoreBookPromo } from '../../../lib/store-promo';
import { CONTAINER, H2_CLASS, buttonClass } from '../../../components/home/ui';
import { CHECKOUT_COPY } from '../../../components/store/shop/checkoutCopy';
import { CheckField, Collapse } from '../../../components/auth/fields';
import { CartLine, Field, FormSection, MiniLines, Roll, SelectField, Steps, SummaryRow } from '../../../components/store/shop/CheckoutParts';
import { COPY } from '../../../components/store/shop/content';
import { LINK, usePrice } from '../../../components/store/shop/parts';
import PaymentMethods, { type Method } from '../../../components/store/shop/PaymentMethods';

const LOGOS: Record<string, Method[]> = {
  reduniq_card: ['visa', 'mastercard'],
  reduniq_mbway: ['mbway'],
  reduniq_pix: ['pix'],
  reduniq_multibanco: ['multibanco'],
};

const getVatRate = (product: Product) => (product.isPhysical ? 0.06 : 0.23);

const getVatBreakdown = (value: number, rate: number) => {
  const base = value / (1 + rate);
  const vat = value - base;
  return { base, vat };
};

const formatVatDisplay = (vatValue: number, formatter: (value: number) => string) => {
  if (vatValue > 0 && vatValue < 0.01) return `< ${formatter(0.01)}`;
  return formatter(vatValue);
};

type AddressSuggestion = {
  label: string;
  address1: string;
  city: string;
  postalCode: string;
  country: string;
};

type SavedProfile = {
  numero_socio?: number | null;
  nome?: string | null;
  email?: string | null;
  telefone?: string | null;
  address?: string | null;
  postal_code?: string | null;
  country?: string | null;
  nif?: string | null;
  is_membro?: boolean | null;
  estado_quota?: string | null;
  tipo_subscricao?: string | null;
  proxima_quota?: string | null;
  store_credits?: number | null;
};

const getCartItemKey = (item: Pick<CartItem, 'id' | 'variantId' | 'variantName'>) =>
  `${item.id}::${item.variantId || item.variantName || 'default'}`;

const normalizeCartItems = (items: CartItem[]) => {
  const merged = new Map<string, CartItem>();

  items.forEach((item) => {
    if (!item?.id || item.qty <= 0) return;
    const key = getCartItemKey(item);
    const existing = merged.get(key);

    merged.set(key, existing
      ? { ...existing, qty: existing.qty + item.qty }
      : { ...item });
  });

  return Array.from(merged.values());
};

const ADDRESS_AUTOCOMPLETE_ENABLED = process.env.NEXT_PUBLIC_ADDRESS_AUTOCOMPLETE === '1';
const PHOTON_ENDPOINT = 'https://photon.komoot.io/api';

const loadCheckoutDraft = () => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem('store:checkout');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const saveCheckoutDraft = (data: any) => {
  if (typeof window === 'undefined') return;
  localStorage.setItem('store:checkout', JSON.stringify(data));
};

export default function CheckoutPage() {
  const { locale } = useLocale();
  const spanish = useSiteLocale().locale === 'es';
  const isEn = locale === 'en';
  // Os mesmos preços da loja: uma só moeda, sem arredondar.
  const { format: formatPrice, currency } = usePrice(locale);
  const countryOptions = useMemo(() => listCountryOptions(isEn ? 'en' : 'pt-PT'), [isEn]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);

  // Form State
  const [buyer, setBuyer] = useState({
    fullName: '',
    email: '',
    nif: '',
    phone: '',
  });
  const [shipping, setShipping] = useState({
    address1: '',
    address2: '',
    doorNumber: '',
    city: '',
    postalCode: '',
    country: 'PT',
  });
  const [billing, setBilling] = useState({
    address1: '',
    city: '',
    postalCode: '',
    country: 'PT',
  });
  const [billingSameAsShipping, setBillingSameAsShipping] = useState(true);

  const [savedProfile, setSavedProfile] = useState<SavedProfile | null>(null);
  const [useSavedAddress, setUseSavedAddress] = useState(false);
  const [saveAddress, setSaveAddress] = useState(false);
  const [saveCheckout, setSaveCheckout] = useState(false);
  const [addressSuggestions, setAddressSuggestions] = useState<AddressSuggestion[]>([]);
  const [addressLoading, setAddressLoading] = useState(false);
  const [isMemberActive, setIsMemberActive] = useState(false);
  const [selectedPaymentId, setSelectedPaymentId] = useState(UNIFIED_ONLINE_PAYMENT_OPTIONS[0].id);
  const [ownedDigitalProductIds, setOwnedDigitalProductIds] = useState<Set<string>>(new Set());
  const [checkoutStartedTracked, setCheckoutStartedTracked] = useState(false);

  // Cada passo começa no topo da página.
  const panel = useRef<HTMLDivElement>(null);
  // Se faltar um dado, leva a pessoa ao primeiro campo por preencher.
  useEffect(() => {
    if (!error) return;
    const empty = Array.from(panel.current?.querySelectorAll<HTMLInputElement>('input[required]') ?? []).find((input) => !input.value && !input.closest('[inert]'));
    empty?.focus({ preventScroll: true });
    empty?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [error]);

  const lastStep = useRef(step);
  const [cameFrom, setCameFrom] = useState({ step, back: false });
  if (cameFrom.step !== step) setCameFrom({ step, back: step < cameFrom.step });
  useEffect(() => {
    if (lastStep.current === step) return;
    lastStep.current = step;
    window.scrollTo({ top: 0 });
  }, [step]);

  // Store Credits Gamification
  const [applyCredits, setApplyCredits] = useState(false);
  const storeCreditsBalance = savedProfile?.store_credits || 0;
  // Set default billing logic based on cart type
  useEffect(() => {
    // Enquanto os produtos não chegam não se sabe; sem isto a caixa ficava sempre desmarcada.
    if (!cart.length || !products.length) return;
    // If no physical items, billing cannot be same as shipping because shipping is hidden/optional
    const hasPhysical = cart.map(i => products.find(p => p.id === i.id)).some(p => p?.isPhysical);
    if (!hasPhysical) setBillingSameAsShipping(false);
  }, [cart, products]);

  const countryMeta = useMemo(() => resolveCountryMeta(shipping.country), [shipping.country]);
  const billingCountryMeta = useMemo(() => resolveCountryMeta(billing.country), [billing.country]);
  const selectedPayment = useMemo(
    () => UNIFIED_ONLINE_PAYMENT_OPTIONS.find((option) => option.id === selectedPaymentId) ?? UNIFIED_ONLINE_PAYMENT_OPTIONS[0],
    [selectedPaymentId],
  );
  const nifLabel = shipping.country === 'BR' ? 'CPF' : (isEn ? 'Tax number' : 'NIF');
  const postalLabel = isEn ? 'Postal code or ZIP' : 'Código postal';

  const isValidNif = (value: string, country: string) => {
    const digits = value.replace(/\\D/g, '');
    if (!digits) return true;
    if (country === 'PT') return digits.length === 9;
    if (country === 'BR') return digits.length === 11;
    return digits.length >= 6;
  };

  const cartEntries = useMemo(() => {
    return cart
      .map((item) => {
        const product = products.find((prod) => prod.id === item.id);
        if (!product) return null;
        const basePrice = Number(product.price || 0);
        const promoPrice = applyStoreBookPromo(basePrice, product);
        const memberPrice = applyMemberDiscount(basePrice, isMemberActive);
        const effectivePrice = promoPrice.active ? promoPrice.discountedPrice : memberPrice;
        return {
          ...product,
          cartKey: getCartItemKey(item),
          variantId: item.variantId,
          qty: item.qty,
          variantName: item.variantName,
          basePrice,
          price: effectivePrice,
          baseTotal: basePrice * item.qty,
          total: effectivePrice * item.qty,
          promoActive: promoPrice.active,
          promoDiscount: promoPrice.active ? promoPrice.discountAmount * item.qty : 0,
          memberDiscount: !promoPrice.active && isMemberActive ? (basePrice - memberPrice) * item.qty : 0,
        };
      })
      .filter(Boolean) as Array<Product & { cartKey: string; variantId?: string; qty: number; total: number; baseTotal: number; basePrice: number; price: number; variantName?: string; promoActive: boolean; promoDiscount: number; memberDiscount: number }>;
  }, [cart, products, isMemberActive]);

  const hasPhysical = cartEntries.some((item) => item.isPhysical);
  const baseSubtotal = useMemo(() => cartEntries.reduce((sum, item) => sum + item.baseTotal, 0), [cartEntries]);
  const discountedTotal = useMemo(() => cartEntries.reduce((sum, item) => sum + item.total, 0), [cartEntries]);
  const promoDiscountValue = useMemo(() => cartEntries.reduce((sum, item) => sum + item.promoDiscount, 0), [cartEntries]);
  const memberDiscountValue = useMemo(() => cartEntries.reduce((sum, item) => sum + item.memberDiscount, 0), [cartEntries]);
  const potentialMemberSavings = useMemo(
    () => cartEntries.reduce((sum, item) => sum + (item.promoActive ? 0 : item.baseTotal * MEMBER_DISCOUNT_RATE), 0),
    [cartEntries],
  );
  const vatTotals = useMemo(() => {
    return cartEntries.reduce(
      (acc, item) => {
        const rate = getVatRate(item);
        const breakdown = getVatBreakdown(item.total, rate);
        acc.base += breakdown.base;
        acc.vat += breakdown.vat;
        return acc;
      },
      { base: 0, vat: 0 },
    );
  }, [cartEntries]);

  const shippingCost = useMemo(
    () => getShippingCost(shipping.country, hasPhysical),
    [shipping.country, hasPhysical],
  );
  const shippingOrigin = useMemo(
    () => (hasPhysical ? getShippingOrigin(shipping.country) : null),
    [shipping.country, hasPhysical],
  );
  const rawTotalWithShipping = useMemo(
    () => discountedTotal + (typeof shippingCost === 'number' ? shippingCost : 0),
    [discountedTotal, shippingCost],
  );

  const appliedCreditsValue = useMemo(() => {
    if (!applyCredits || storeCreditsBalance <= 0) return 0;
    return Math.min(storeCreditsBalance, rawTotalWithShipping);
  }, [applyCredits, storeCreditsBalance, rawTotalWithShipping]);

  const totalToPay = useMemo(() => Math.max(0, rawTotalWithShipping - appliedCreditsValue), [rawTotalWithShipping, appliedCreditsValue]);
  const checkoutAnalyticsBase = useMemo(() => ({
    step,
    item_count: cartEntries.reduce((sum, item) => sum + item.qty, 0),
    unique_items: cartEntries.length,
    cart_total: Number(rawTotalWithShipping.toFixed(2)),
    total_to_pay: Number(totalToPay.toFixed(2)),
    has_physical: hasPhysical,
    has_member_discount: isMemberActive && memberDiscountValue > 0,
    has_book_promo: promoDiscountValue > 0,
    uses_store_credits: applyCredits && appliedCreditsValue > 0,
    locale,
  }), [appliedCreditsValue, applyCredits, cartEntries, hasPhysical, isMemberActive, locale, memberDiscountValue, promoDiscountValue, rawTotalWithShipping, step, totalToPay]);

  // Load Data Effects
  useEffect(() => {
    const normalizedCart = normalizeCartItems(loadCart());
    setCart(normalizedCart);
    saveCart(normalizedCart);
    const draft = loadCheckoutDraft();
    if (draft?.saveCheckout) {
      setSaveCheckout(true);
      if (draft?.buyer) setBuyer((prev) => ({ ...prev, ...draft.buyer }));
      if (draft?.shipping) setShipping(draft.shipping);
    }
  }, []);

  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);

  useEffect(() => {
    const loadSession = async () => {
      if (!supabaseBrowser) return;
      const { data } = await supabaseBrowser.auth.getSession();
      const session = data.session;
      setSessionToken(session?.access_token ?? null);
      setSessionUserId(session?.user?.id ?? null);
      if (session?.user?.email) {
        setBuyer((prev) => (prev.email ? prev : { ...prev, email: session.user?.email || '' }));
      }
      if (session?.user?.id) {
        const { data: profile } = await supabaseBrowser
          .from('membros')
          .select('nome, email, telefone, address, postal_code, country, nif, is_membro, estado_quota, tipo_subscricao, proxima_quota, store_credits')
          .eq('id', session.user.id)
          .maybeSingle();
        if (profile) {
          setSavedProfile(profile as SavedProfile);
          setIsMemberActive(isActiveMember(profile));
          setBuyer((prev) => ({
            fullName: prev.fullName || profile.nome || '',
            email: prev.email || profile.email || session.user?.email || '',
            phone: prev.phone || profile.telefone || '',
            nif: prev.nif || profile.nif || '',
          }));
          const hasSavedAddress = !!(profile.address || profile.postal_code || profile.country);
          if (hasSavedAddress) {
            setShipping((prev) => {
              const hasLocal = !!(prev.address1 || prev.postalCode || prev.city || prev.doorNumber);
              if (hasLocal) return prev;
              return {
                ...prev,
                address1: profile.address || '',
                postalCode: profile.postal_code || '',
                country: profile.country || prev.country,
              };
            });
            setUseSavedAddress(true);
          }
        }
      }
    };
    loadSession();
  }, []);

  useEffect(() => {
    const loadProducts = async () => {
      setLoadingProducts(true);
      try {
        const res = await fetch(`/api/store/products?includeVariants=0&locale=${locale}`);
        if (!res.ok) return;
        const data = await res.json();
        setProducts(data.products || []);
      } catch (err) {
        console.warn('Produtos indisponíveis.', err);
      } finally {
        setLoadingProducts(false);
      }
    };
    loadProducts();
  }, [locale]);

  useEffect(() => {
    if (!cartEntries.length || checkoutStartedTracked) return;
    captureStoreEvent('store_checkout_started', checkoutAnalyticsBase);
    setCheckoutStartedTracked(true);
  }, [cartEntries.length, checkoutAnalyticsBase, checkoutStartedTracked]);

  useEffect(() => {
    if (!cartEntries.length) return;
    captureStoreEvent('store_checkout_step_viewed', checkoutAnalyticsBase);
  }, [cartEntries.length, checkoutAnalyticsBase]);

  useEffect(() => {
    const loadOwnedDigitalProducts = async () => {
      if (!sessionToken) {
        setOwnedDigitalProductIds(new Set());
        return;
      }
      try {
        const res = await fetch('/api/store/library', {
          headers: { Authorization: `Bearer ${sessionToken}` },
        });
        if (!res.ok) return;
        const data = await res.json();
        const ids = new Set<string>(
          Array.isArray(data?.items)
            ? data.items
              .map((item: any) => String(item?.productId || '').trim())
              .filter((id: string) => id.length > 0)
            : [],
        );
        setOwnedDigitalProductIds(ids);
      } catch {
        // Non-blocking check; checkout must remain usable.
      }
    };
    loadOwnedDigitalProducts();
  }, [sessionToken]);

  useEffect(() => {
    if (saveCheckout) {
      saveCheckoutDraft({ buyer, shipping, saveCheckout: true });
    } else {
      saveCheckoutDraft({ saveCheckout: false });
    }
  }, [buyer, shipping, saveCheckout]);

  // Autocomplete Logic
  useEffect(() => {
    if (!ADDRESS_AUTOCOMPLETE_ENABLED) return;
    const query = shipping.address1.trim();
    if (query.length < 4) {
      setAddressSuggestions([]);
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => {
      const fetchSuggestions = async () => {
        setAddressLoading(true);
        try {
          const countryLabel = shipping.country
            ? countryOptions.find((option) => option.code === shipping.country)?.label
            : '';
          const queryText = countryLabel ? `${query}, ${countryLabel}` : query;
          const params = new URLSearchParams({ q: queryText, limit: '5', lang: isEn ? 'en' : 'pt' });
          const url = `${PHOTON_ENDPOINT}?${params.toString()}`;
          const res = await fetch(url, { signal: controller.signal });
          if (!res.ok) { setAddressSuggestions([]); return; }
          const data = (await res.json()) as { features?: Array<any> };
          const suggestions =
            data.features?.map((feature) => ({
              label: feature.properties?.name
                ? `${feature.properties.name}${feature.properties?.city ? `, ${feature.properties.city}` : ''}`
                : feature.properties?.label || queryText,
              address1: feature.properties?.street
                ? `${feature.properties.street}${feature.properties?.housenumber ? ` ${feature.properties.housenumber}` : ''}`
                : feature.properties?.name || queryText,
              city: feature.properties?.city || feature.properties?.town || feature.properties?.village || '',
              postalCode: feature.properties?.postcode || '',
              country: feature.properties?.countrycode ? feature.properties.countrycode.toUpperCase() : shipping.country,
            })) || [];
          setAddressSuggestions(suggestions);
        } catch (err) {
          if ((err as Error).name !== 'AbortError') setAddressSuggestions([]);
        } finally {
          setAddressLoading(false);
        }
      };
      fetchSuggestions();
    }, 350);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [shipping.address1, shipping.country, countryOptions, isEn]);

  const applySavedAddress = (profile: SavedProfile) => {
    setShipping((prev) => ({
      ...prev,
      address1: profile.address || prev.address1,
      postalCode: profile.postal_code || prev.postalCode,
      country: profile.country || prev.country,
    }));
  };

  const updateQty = (cartKey: string, qty: number) => {
    setCart((prev) => {
      const next = normalizeCartItems(
        qty <= 0
          ? prev.filter((item) => getCartItemKey(item) !== cartKey)
          : prev.map((item) => (getCartItemKey(item) === cartKey ? { ...item, qty } : item)),
      );
      saveCart(next);
      return next;
    });
  };

  const nextStep = () => {
    setError(null);
    if (step === 1) {
      if (!cartEntries.length) {
        setError(isEn ? 'Add items to your cart.' : 'Adiciona artigos ao carrinho.');
        captureStoreEvent('store_checkout_validation_failed', { ...checkoutAnalyticsBase, reason: 'empty_cart' });
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      if (!buyer.fullName || !buyer.email) {
        setError(isEn ? "Enter the buyer's name and email." : 'Indica o nome e o email do comprador.');
        captureStoreEvent('store_checkout_validation_failed', { ...checkoutAnalyticsBase, reason: 'buyer_missing' });
        return;
      }
      if (!isValidNif(buyer.nif, shipping.country)) {
        setError(shipping.country === 'BR' ? (isEn ? 'Invalid CPF.' : 'CPF inválido.') : (isEn ? 'Invalid tax number.' : 'NIF inválido.'));
        captureStoreEvent('store_checkout_validation_failed', { ...checkoutAnalyticsBase, reason: 'tax_number_invalid', country: shipping.country || null });
        return;
      }

      if (hasPhysical) {
        if (!shipping.address1 || !shipping.doorNumber || !shipping.city || !shipping.postalCode) {
          setError(isEn ? 'Enter the full shipping address.' : 'Indica a morada de envio completa.');
          captureStoreEvent('store_checkout_validation_failed', { ...checkoutAnalyticsBase, reason: 'shipping_missing', country: shipping.country || null });
          return;
        }
        if (!shipping.country) {
          setError(isEn ? 'Select the shipping country.' : 'Seleciona o país de envio.');
          captureStoreEvent('store_checkout_validation_failed', { ...checkoutAnalyticsBase, reason: 'shipping_country_missing' });
          return;
        }
        if (!isPhysicalShippingAllowed(shipping.country)) {
          setError(isEn ? 'Physical shipping is not available for this country.' : 'Envio físico não disponível para este país.');
          captureStoreEvent('store_checkout_validation_failed', { ...checkoutAnalyticsBase, reason: 'shipping_country_blocked', country: shipping.country });
          return;
        }
        if (!validatePostalCode(shipping.country, shipping.postalCode)) {
          setError(getPostalInvalidMessage(shipping.country, isEn ? 'en' : 'pt-PT'));
          captureStoreEvent('store_checkout_validation_failed', { ...checkoutAnalyticsBase, reason: 'shipping_postal_invalid', country: shipping.country });
          return;
        }
      }

      if (!billingSameAsShipping) {
        if (!billing.address1 || !billing.city || !billing.postalCode) {
          setError(isEn ? 'Enter the full billing address.' : 'Indica a morada de faturação completa.');
          captureStoreEvent('store_checkout_validation_failed', { ...checkoutAnalyticsBase, reason: 'billing_missing', country: billing.country || null });
          return;
        }
        if (!billing.country) {
          setError(isEn ? 'Select the billing country.' : 'Seleciona o país de faturação.');
          captureStoreEvent('store_checkout_validation_failed', { ...checkoutAnalyticsBase, reason: 'billing_country_missing' });
          return;
        }
        if (!validatePostalCode(billing.country, billing.postalCode)) {
          setError(isEn ? `Invalid billing postal code (${billing.country}).` : `Código postal de faturação inválido (${billing.country}).`);
          captureStoreEvent('store_checkout_validation_failed', { ...checkoutAnalyticsBase, reason: 'billing_postal_invalid', country: billing.country });
          return;
        }
      }

      setStep(3);
    }
  };

  const previousStep = () => {
    setError(null);
    setStep((prev) => Math.max(1, prev - 1));
  };

  const handleCheckout = async () => {
    if (!cartEntries.length) return;
    setLoading(true);
    setError(null);
    captureStoreEvent('store_checkout_payment_submitted', {
      ...checkoutAnalyticsBase,
      payment_provider: totalToPay === 0 ? 'wallet' : selectedPayment.provider,
      shipping_country: hasPhysical ? shipping.country : null,
      billing_country: billingSameAsShipping ? shipping.country : billing.country,
    });
    try {
      if (saveAddress && supabaseBrowser && sessionUserId) {
        await supabaseBrowser.from('membros').update({
          nome: buyer.fullName || null,
          email: buyer.email || null,
          telefone: buyer.phone || null,
          nif: buyer.nif || null,
          address: shipping.address1 || null,
          postal_code: shipping.postalCode || null,
          country: shipping.country || null,
        }).eq('id', sessionUserId);
      }
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      let tokenToUse = sessionToken;
      if (supabaseBrowser) {
        const { data } = await supabaseBrowser.auth.getSession();
        tokenToUse = data.session?.access_token ?? tokenToUse;
      }
      if (tokenToUse) headers.Authorization = `Bearer ${tokenToUse}`;
      const res = await fetch('/api/store/checkout', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          items: cartEntries.map((item) => ({ id: item.id, name: item.name, price: item.price, qty: item.qty })),
          locale,
          total: Number(rawTotalWithShipping.toFixed(2)),
          finalTotalToPay: Number(totalToPay.toFixed(2)),
          applyStoreCredits: applyCredits && storeCreditsBalance > 0,
          appliedCreditsValue: Number(appliedCreditsValue.toFixed(2)),
          provider: totalToPay === 0 ? 'wallet' : selectedPayment.provider, // Instant bypass if 0
          // Abre a Reduniq já na página do método escolhido, como nas doações.
          reduniqSolution: totalToPay === 0 ? undefined : REDUNIQ_SOLUTIONS[selectedPayment.id],
          buyer,
          shipping: hasPhysical ? shipping : null,
          billing: billingSameAsShipping ? { ...shipping, address1: `${shipping.address1} ${shipping.doorNumber}`.trim() } : billing,
          analytics: getAnalyticsRequestContext(),
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.message || (isEn ? 'Could not start the payment.' : 'Não foi possível iniciar o pagamento.'));
      }
      const { url, orderRef } = await res.json();
      if (!url) throw new Error(isEn ? 'Server error.' : 'Erro no servidor.');
      captureStoreEvent('store_payment_started', {
        ...checkoutAnalyticsBase,
        payment_provider: totalToPay === 0 ? 'wallet' : selectedPayment.provider,
      });
      window.location.href = url;
    } catch (err: any) {
      setError(err?.message || (isEn ? 'Error starting payment.' : 'Erro ao iniciar pagamento.'));
      captureStoreEvent('store_checkout_payment_failed', {
        ...checkoutAnalyticsBase,
        payment_provider: totalToPay === 0 ? 'wallet' : selectedPayment.provider,
        reason: err?.message ? String(err.message).slice(0, 120) : 'unknown',
      });
    } finally {
      setLoading(false);
    }
  };

  const copy = CHECKOUT_COPY[spanish ? 'es' : isEn ? 'en' : 'pt'];
  const storeHref = spanish ? '/es/tienda' : getStoreHomePath(locale);
  const nothingToPay = totalToPay === 0;
  const hasDigital = cartEntries.some((item) => !item.isPhysical);
  const eur = new Intl.NumberFormat(isEn ? 'en-IE' : 'pt-PT', { style: 'currency', currency: 'EUR' }).format(totalToPay);
  const shippingCountries = countryOptions.filter((option) => isPhysicalShippingAllowed(option.code) || option.code === shipping.country);
  const goBackTo = (target: number) => { setError(null); setStep(target); };
  const mainAction = step === 3 ? handleCheckout : nextStep;
  const mainLabel = step === 1 ? copy.toDetails : step === 2 ? copy.toPayment : nothingToPay ? copy.confirmFree : copy.pay(formatPrice(totalToPay));
  const shortLabel = step === 3 ? (nothingToPay ? copy.confirmShort : copy.payShort) : step === 1 ? copy.toDetails : copy.next;
  const spinner = <Loader2 aria-hidden className="size-5 animate-spin" />;

  const shell = (children: ReactNode) => (
    <main className="home-page min-h-screen bg-white text-ink">
      <div className={`${CONTAINER} pb-40 pt-[calc(1.25rem+env(safe-area-inset-top,0px))] lg:pb-28 lg:pt-28`}>
        <Link href={storeHref} className="-ml-1.5 mb-3 inline-flex min-h-11 items-center gap-1 text-[15px] font-semibold text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-brand"><ChevronLeft size={20} aria-hidden />{copy.back}</Link>
        {children}
      </div>
    </main>
  );

  if (loadingProducts && step === 1) {
    return shell(<div role="status" className="flex min-h-[50vh] items-center justify-center text-muted"><Loader2 aria-hidden className="size-8 animate-spin" /><span className="sr-only">{copy.loading}</span></div>);
  }

  if (!cartEntries.length) {
    // Com artigos guardados mas sem produtos, foi a lista que falhou, não o carrinho que está vazio.
    const failed = cart.length > 0;
    return shell(
      <div className="flex min-h-[50vh] flex-col items-center justify-center text-center">
        <span className="flex size-20 items-center justify-center rounded-full bg-paper"><ShoppingBag size={32} strokeWidth={1.6} aria-hidden /></span>
        <h1 className="mt-7 text-3xl font-semibold tracking-[-0.03em] text-balance sm:text-4xl">{failed ? copy.failed : copy.empty}</h1>
        <p className="mt-3 max-w-md text-lg leading-relaxed text-muted text-pretty">{failed ? copy.failedText : copy.emptyText}</p>
        {failed
          ? <button type="button" onClick={() => window.location.reload()} className={buttonClass('primary', 'font-semibold! mt-8 min-h-14 cursor-pointer px-9 text-[17px]')}>{copy.failedButton}</button>
          : <Link href={storeHref} className={buttonClass('primary', 'mt-8 min-h-14 px-9 text-[17px]')}>{copy.emptyButton}</Link>}
      </div>,
    );
  }

  return shell(
    <>
      <Steps step={step} copy={copy} onGo={goBackTo} />
      <div className="mt-7 grid gap-10 lg:mt-10 lg:grid-cols-[minmax(0,1fr)_25rem] lg:gap-16">
        <div key={step} ref={panel} className="checkout-step min-w-0" style={{ '--checkout-from': cameFrom.back ? '-28px' : '28px' } as CSSProperties}>
          {step === 1 && (
            <>
              <h1 className={H2_CLASS}>{copy.cart}</h1>
              <ul className="mt-6 border-t border-ink/10">
                {cartEntries.map((item) => (
                  <CartLine key={item.cartKey} item={item} locale={locale} copy={copy} format={formatPrice} owned={!item.isPhysical && ownedDigitalProductIds.has(item.id)} onQty={(qty) => updateQty(item.cartKey, qty)} />
                ))}
              </ul>
            </>
          )}

          {step === 2 && (
            <>
              <h1 className="sr-only">{copy.steps[1]}</h1>
              <FormSection title={copy.buyer} text={hasDigital ? copy.buyerDigital : copy.buyerText}>
                <Field wide label={copy.name} autoComplete="name" value={buyer.fullName} onChange={(e) => setBuyer({ ...buyer, fullName: e.target.value })} />
                <Field wide label={copy.email} type="email" autoComplete="email" value={buyer.email} onChange={(e) => setBuyer({ ...buyer, email: e.target.value })} />
                <Field
                  label={copy.phone}
                  optional={copy.optional}
                  type="tel"
                  autoComplete="tel"
                  value={buyer.phone}
                  onChange={(e) => setBuyer({ ...buyer, phone: withCountryPrefix(e.target.value, shipping.country) })}
                  onBlur={() => setBuyer({ ...buyer, phone: normalizePhone(withCountryPrefix(buyer.phone, shipping.country)) })}
                  placeholder={countryMeta?.phoneExample}
                />
                <Field label={nifLabel} optional={copy.optional} inputMode="numeric" value={buyer.nif} onChange={(e) => setBuyer({ ...buyer, nif: e.target.value })} />
              </FormSection>

              {hasPhysical && (
                <FormSection title={copy.shipTo} text={copy.shipText}>
                  {savedProfile && (savedProfile.address || savedProfile.postal_code || savedProfile.country) && (
                    <div className="rounded-xl bg-paper px-4 py-2.5 sm:col-span-2">
                      <CheckField checked={useSavedAddress} onChange={(checked) => { setUseSavedAddress(checked); if (checked && savedProfile) applySavedAddress(savedProfile); }}>
                        {copy.saved}
                        <span className="mt-0.5 block text-[15px] text-muted">{[savedProfile.address, savedProfile.postal_code, savedProfile.country].filter(Boolean).join(', ')}</span>
                      </CheckField>
                    </div>
                  )}
                  <SelectField label={copy.country} autoComplete="shipping country" value={shipping.country} onChange={(e) => setShipping({ ...shipping, country: e.target.value })}>
                    {shippingCountries.map((option) => <option key={option.code} value={option.code}>{option.label}</option>)}
                  </SelectField>
                  <Field wide label={copy.address} autoComplete="shipping address-line1" value={shipping.address1} onChange={(e) => setShipping({ ...shipping, address1: e.target.value })}>
                    {ADDRESS_AUTOCOMPLETE_ENABLED && addressLoading && <Loader2 aria-hidden className="absolute right-4 top-12 size-4 animate-spin text-muted" />}
                    {ADDRESS_AUTOCOMPLETE_ENABLED && addressSuggestions.length > 0 && (
                      <div className="absolute z-10 mt-1.5 w-full overflow-hidden rounded-xl border border-ink/10 bg-white shadow-[0_24px_60px_-16px_rgba(15,27,51,0.4)]">
                        {addressSuggestions.map((s, i) => (
                          <button key={i} type="button" onClick={() => { setShipping({ ...shipping, address1: s.address1, city: s.city || shipping.city, postalCode: s.postalCode || shipping.postalCode, country: s.country || shipping.country }); setAddressSuggestions([]); }} className="block min-h-12 w-full cursor-pointer px-4 py-3 text-left text-base hover:bg-paper">{s.label}</button>
                        ))}
                      </div>
                    )}
                  </Field>
                  <Field label={copy.door} value={shipping.doorNumber} onChange={(e) => setShipping({ ...shipping, doorNumber: e.target.value })} />
                  <Field label={copy.address2} optional={copy.optional} autoComplete="shipping address-line2" value={shipping.address2} onChange={(e) => setShipping({ ...shipping, address2: e.target.value })} />
                  <Field
                    label={copy.postal[shipping.country] ?? postalLabel}
                    autoComplete="shipping postal-code"
                    value={shipping.postalCode}
                    onChange={(e) => setShipping({ ...shipping, postalCode: formatPostalCode(e.target.value, shipping.country) })}
                    inputMode={getPostalInputMode(shipping.country)}
                    placeholder={countryMeta?.postalPlaceholder}
                  />
                  <Field label={copy.city} autoComplete="shipping address-level2" value={shipping.city} onChange={(e) => setShipping({ ...shipping, city: e.target.value })} />
                </FormSection>
              )}

              <FormSection title={copy.billing}>
                {hasPhysical && <div className="sm:col-span-2"><CheckField checked={billingSameAsShipping} onChange={setBillingSameAsShipping}>{copy.same}</CheckField></div>}
                <div className="sm:col-span-2">
                  <Collapse open={!billingSameAsShipping || !hasPhysical}>
                    <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
                    <SelectField label={copy.country} autoComplete="billing country" value={billing.country} onChange={(e) => setBilling({ ...billing, country: e.target.value })}>
                      {countryOptions.map((option) => <option key={option.code} value={option.code}>{option.label}</option>)}
                    </SelectField>
                    <Field wide label={copy.billingAddress} autoComplete="billing street-address" value={billing.address1} onChange={(e) => setBilling({ ...billing, address1: e.target.value })} />
                    <Field
                      label={copy.postal[billing.country] ?? postalLabel}
                      autoComplete="billing postal-code"
                      value={billing.postalCode}
                      onChange={(e) => setBilling({ ...billing, postalCode: formatPostalCode(e.target.value, billing.country) })}
                      inputMode={getPostalInputMode(billing.country)}
                      placeholder={billingCountryMeta?.postalPlaceholder}
                    />
                    <Field label={copy.city} autoComplete="billing address-level2" value={billing.city} onChange={(e) => setBilling({ ...billing, city: e.target.value })} />
                    </div>
                  </Collapse>
                </div>
                <div className="sm:col-span-2">
                  {sessionUserId && <CheckField checked={saveAddress} onChange={setSaveAddress}>{copy.updateProfile}</CheckField>}
                  <CheckField checked={saveCheckout} onChange={setSaveCheckout}>{copy.remember}</CheckField>
                </div>
              </FormSection>
            </>
          )}

          {step === 3 && (
            <>
              <dl className="mb-10 rounded-2xl border border-ink/10 px-5 text-[17px] sm:px-6">
                {[
                  [copy.contact, buyer.email],
                  ...(hasPhysical ? [[copy.sendTo, [`${shipping.address1} ${shipping.doorNumber}`, `${shipping.postalCode} ${shipping.city}`].join(', ')]] : []),
                ].map(([label, value]) => (
                  <div key={label} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-b border-ink/10 py-3.5 last:border-0 sm:grid-cols-[7rem_minmax(0,1fr)_auto]">
                    <dt className="col-start-1 text-[15px] text-muted">{label}</dt>
                    <dd className="col-start-1 min-w-0 break-words sm:col-start-2">{value}</dd>
                    <dd className="col-start-2 row-span-2 row-start-1 sm:col-start-3 sm:row-span-1"><button type="button" onClick={() => goBackTo(2)} aria-label={`${copy.change}: ${label}`} className={`min-h-11 cursor-pointer text-[15px]! font-semibold! ${LINK}`}>{copy.change}</button></dd>
                  </div>
                ))}
              </dl>

              {nothingToPay ? (
                <>
                  <h1 className={H2_CLASS}>{copy.steps[2]}</h1>
                  <p className="mt-4 text-lg leading-relaxed text-muted">{copy.covered}</p>
                </>
              ) : (
                <fieldset>
                  <legend><h1 className={H2_CLASS}>{copy.payment}</h1></legend>
                  <div className="mt-6 grid gap-3">
                    {UNIFIED_ONLINE_PAYMENT_OPTIONS.map((option) => {
                      const [label, description] = copy.methods[option.id] ?? [option.label, option.description];
                      return (
                        <label key={option.id} className="flex min-h-[4.75rem] cursor-pointer items-center gap-4 rounded-2xl border border-ink/15 px-5 py-3 transition-[border-color,background-color,box-shadow] duration-200 hover:border-ink/45 has-[:checked]:border-brand has-[:checked]:bg-brand/[0.04] has-[:checked]:shadow-[inset_0_0_0_1px_var(--color-brand)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand">
                          <input
                            type="radio"
                            name="payment-method"
                            value={option.id}
                            checked={selectedPaymentId === option.id}
                            onChange={() => {
                              setSelectedPaymentId(option.id);
                              captureStoreEvent('store_payment_method_selected', {
                                ...checkoutAnalyticsBase,
                                payment_provider: option.provider,
                                payment_method: option.id,
                              });
                            }}
                            className="size-5 shrink-0 cursor-pointer appearance-none rounded-full border border-ink/35 bg-white bg-none outline-none transition-[border-width] duration-200 checked:border-[6px] checked:border-brand"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block text-[17px] font-semibold">{label}</span>
                            <span className="block text-[15px] text-muted">{description}</span>
                          </span>
                          {LOGOS[option.id] && <span aria-hidden className="shrink-0"><PaymentMethods label="" methods={LOGOS[option.id]} className="!gap-x-3" /></span>}
                        </label>
                      );
                    })}
                  </div>
                  <p className="mt-6 flex items-start gap-3 text-[17px] leading-relaxed text-muted"><ShieldCheck size={22} aria-hidden className="mt-0.5 shrink-0 text-brand" />{copy.secure((copy.methods[selectedPayment.id] ?? [selectedPayment.label])[0])}</p>
                </fieldset>
              )}
            </>
          )}

          {error && <p role="alert" className="mt-6 hidden rounded-xl bg-red-50 px-5 py-4 text-[17px] font-semibold text-red-800 lg:block">{copy.errors[error] ?? error}</p>}

          {step > 1 && (
            <div className="mt-8 hidden items-center gap-3 lg:flex">
              <button type="button" onClick={mainAction} disabled={loading} className={buttonClass('primary', 'font-semibold! min-h-14 cursor-pointer px-9 text-[17px] disabled:pointer-events-none disabled:opacity-60')}>{loading ? spinner : mainLabel}</button>
              <button type="button" onClick={previousStep} className={buttonClass('secondary', 'font-semibold! min-h-14 cursor-pointer text-[17px]')}>{copy.previous}</button>
            </div>
          )}
        </div>

        <aside aria-label={copy.summary} className="lg:sticky lg:top-28 lg:self-start">
          <div className="rounded-3xl bg-paper p-6 sm:p-8">
            <h2 className="text-2xl font-semibold tracking-[-0.03em]">{copy.summary}</h2>
            {step > 1 && <MiniLines items={cartEntries} locale={locale} format={formatPrice} />}
            <dl className="mt-5 space-y-3 text-[17px]">
              {(hasPhysical || discountedTotal !== baseSubtotal || appliedCreditsValue > 0) && <SummaryRow label={copy.subtotal}>{formatPrice(baseSubtotal)}</SummaryRow>}
              {promoDiscountValue > 0 && <SummaryRow label={copy.promo}>−{formatPrice(promoDiscountValue)}</SummaryRow>}
              {isMemberActive && memberDiscountValue > 0 && <SummaryRow label={copy.member}>−{formatPrice(memberDiscountValue)}</SummaryRow>}
              {hasPhysical && (
                <SummaryRow label={copy.shipping} note={step > 1 && shippingCost !== null && shippingOrigin ? copy.from[shippingOrigin] : null}>
                  {shippingCost === null ? copy.shippingLater : shippingCost === 0 ? copy.free : formatPrice(shippingCost)}
                </SummaryRow>
              )}
              {appliedCreditsValue > 0 && <SummaryRow label={copy.credits}>−{formatPrice(appliedCreditsValue)}</SummaryRow>}
            </dl>
            <div className="mt-5 flex items-baseline justify-between gap-6 border-t border-ink/10 pt-5">
              <p className="text-xl font-semibold tracking-[-0.02em]">{copy.total}</p>
              <p aria-live="polite" className="text-3xl font-semibold tracking-[-0.03em] tabular-nums"><Roll value={totalToPay}>{formatPrice(totalToPay)}</Roll></p>
            </div>
            <p className="mt-1.5 text-right text-[15px] text-muted">{copy.vat(formatVatDisplay(vatTotals.vat, formatPrice))}</p>
            {currency !== 'EUR' && !nothingToPay && <p className="mt-1 text-right text-[15px] text-muted">{copy.charged(eur)}</p>}

            {(!!savedProfile?.numero_socio || !!savedProfile?.is_membro) && (
              <div className="mt-6 rounded-2xl bg-white p-5">
                <p className="text-[17px] font-semibold">{copy.wallet}</p>
                {storeCreditsBalance > 0
                  ? <CheckField checked={applyCredits} onChange={setApplyCredits}>{copy.walletBalance(formatPrice(storeCreditsBalance))}</CheckField>
                  : <p className="mt-1 text-[15px] text-muted">{copy.walletEmpty}</p>}
                <p className="mt-2 text-[15px] leading-relaxed text-muted">{copy.invite(formatPrice(2.50))} <Link href={isEn ? '/en/member' : '/member'} className={LINK}>{copy.inviteLink}</Link></p>
              </div>
            )}

            {step === 1 && <button type="button" onClick={mainAction} className={buttonClass('primary', 'font-semibold! mt-6 min-h-14 w-full cursor-pointer text-[17px] max-lg:hidden')}>{mainLabel}</button>}
            {step === 1 && <PaymentMethods className="mt-6 lg:justify-center" label={spanish ? 'Puedes pagar con' : COPY[isEn ? 'en' : 'pt'].payWith} methods={['mbway', 'multibanco', 'pix', 'visa', 'mastercard']} />}
            {!isMemberActive && potentialMemberSavings > 0 && (
              <p className="mt-6 border-t border-ink/10 pt-5 text-[15px] leading-relaxed text-muted">{copy.saveAsMember(formatPrice(potentialMemberSavings))} <Link href={isEn ? '/en/become-member' : '/tornar-membro'} target="_blank" className={LINK}>{copy.become}</Link></p>
            )}
          </div>

          <ul className="mt-6 space-y-2.5 px-6 text-[15px] sm:px-8">
            {[...(hasPhysical ? copy.facts.printed : []), ...(hasDigital ? copy.facts.digital : [])].map((fact) => (
              <li key={fact} className="flex items-start gap-2.5"><Check size={18} aria-hidden className="mt-0.5 shrink-0 text-brand" />{fact}</li>
            ))}
          </ul>
          <p className="mt-5 px-6 text-[15px] text-muted sm:px-8">{copy.help} <a href="https://wa.me/351915206815" target="_blank" rel="noopener noreferrer" className={LINK}>{copy.helpLink}</a></p>
          {step === 3 && (
            <p className="mt-5 px-6 text-[15px] leading-relaxed text-muted sm:px-8 [&_a]:underline [&_a]:underline-offset-2 [&_a:hover]:text-ink">
              {spanish ? <>Al confirmar el pedido aceptas las siguientes condiciones en portugués. <Link href="/termos">Términos y condiciones</Link>, <Link href="/privacidade">Política de privacidad</Link>, <Link href="/cookies">Política de cookies</Link> y <Link href="/loja/politica-devolucao">Política de devoluciones</Link>.</> : isEn ? <>By confirming the order, you agree to our{' '}<Link href="/en/terms">Terms and Conditions</Link>,{' '}<Link href="/en/privacy">Privacy Policy</Link>,{' '}<Link href="/en/cookies">Cookie Policy</Link>{' '}and{' '}<Link href="/en/store/return-policy">Return Policy</Link>.</> : <>Ao confirmar a encomenda, concorda com os nossos{' '}<Link href="/termos">Termos e Condições</Link>,{' '}<Link href="/privacidade">Política de Privacidade</Link>,{' '}<Link href="/cookies">Política de Cookies</Link>{' '}e{' '}<Link href="/loja/politica-devolucao">Política de Devolução</Link>.</>}
            </p>
          )}
        </aside>
      </div>

      {/* No telemóvel, o total e o botão acompanham sempre a página. */}
      <div className="fixed inset-x-0 bottom-0 z-[10000] border-t border-ink/10 bg-white px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 lg:hidden">
        <div className="mx-auto max-w-[40rem]">
          {error && <p role="alert" className="checkout-roll mb-3 w-full rounded-xl bg-red-50 px-4 py-3 text-base font-semibold text-red-800">{copy.errors[error] ?? error}</p>}
          <div className="flex items-center gap-3">
            {step > 1 && <button type="button" onClick={previousStep} aria-label={copy.previous} className="flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-ink/15 focus-visible:outline-2 focus-visible:outline-brand"><ChevronLeft size={22} aria-hidden /></button>}
            <p className="min-w-0 flex-1"><span className="block text-[13px] text-muted">{copy.total}</span><span className="block truncate text-xl font-semibold tracking-[-0.02em] tabular-nums"><Roll value={totalToPay}>{formatPrice(totalToPay)}</Roll></span></p>
            <button type="button" onClick={mainAction} disabled={loading} className={buttonClass('primary', 'font-semibold! min-h-13 min-w-36 cursor-pointer motion-safe:active:scale-[0.97] px-6 text-base disabled:pointer-events-none disabled:opacity-60')}>{loading ? spinner : shortLabel}</button>
          </div>
        </div>
      </div>
    </>,
  );
}
