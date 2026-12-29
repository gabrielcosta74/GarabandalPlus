import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '../../../../lib/auth-utils';
import { supabaseServer } from '../../../../lib/supabase';
import { isActiveMember } from '../../../../lib/store-discounts';
import { toMemberContent } from '../../../../lib/member-contents';
import { withSignedFiles } from '../../../../lib/member-files';

export async function GET(req: Request) {
    try {
        const locale = new URL(req.url).searchParams.get('locale');
        const supabase = await createSupabaseServerClient();
        const { data: { user }, error: userError } = await supabase.auth.getUser();

        if (userError || !user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        if (!supabaseServer) {
            return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
        }

        const { data: member, error: memberError } = await supabaseServer
            .from('membros')
            .select('is_membro, estado_quota, tipo_subscricao, proxima_quota')
            .eq('id', user.id)
            .maybeSingle();

        if (memberError) throw memberError;
        if (!isActiveMember(member)) {
            return NextResponse.json({ error: 'Membership required' }, { status: 403 });
        }

        const { data, error } = await supabaseServer
            .from('member_contents')
            .select(`
                *,
                category:member_content_categories(id, name, name_en, slug),
                member_gallery_images(*)
            `)
            .eq('is_published', true)
            .order('created_at', { ascending: false });

        if (error) throw error;

        const contents = await withSignedFiles(
            supabaseServer,
            (data || []).map((item: any) => toMemberContent(item, locale)),
            { reuse: true },
        );

        return NextResponse.json({ contents });

    } catch (error: any) {
        console.error("Member API Error fetching contents:", error);
        return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
    }
}
