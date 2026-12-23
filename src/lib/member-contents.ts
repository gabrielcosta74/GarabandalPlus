type Text = string | null | undefined;

type EnglishFields = {
    title_en?: Text;
    description_en?: Text;
    file_url_en?: Text;
    is_published_en?: boolean | null;
};

type ContentRow = EnglishFields & {
    title: string;
    description?: Text;
    file_url?: Text;
    category?: { name: string; name_en?: Text } | null;
};

/**
 * What a member receives. The English version only goes out in English and once
 * it is published; until then its fields never leave the server, not even as drafts.
 */
export function toMemberContent<T extends ContentRow>(row: T, locale: string | null) {
    const { title_en, description_en, file_url_en, is_published_en, ...item } = row;
    const isEn = locale === 'en';
    const english = isEn && is_published_en === true;

    return {
        ...item,
        title: (english && title_en) || row.title,
        description: (english && description_en) || row.description,
        file_url: (english && file_url_en) || row.file_url,
        category: row.category
            ? { ...row.category, name: (isEn && row.category.name_en) || row.category.name }
            : null,
    };
}

/** Why the English version cannot be shown to members yet, or null when it can. */
export function englishVersionProblem(row: EnglishFields & { type: string }): string | null {
    if (!row.title_en?.trim()) return 'Falta o título em inglês.';
    if (row.type === 'pdf' && !row.file_url_en) return 'Falta o ficheiro em inglês.';
    return null;
}
