// For searching with ILIKE. The signs that mean something there are searched as they are.
export const containing = (text: string) => `%${text.replace(/[\\%_]/g, "\\$&")}%`;
export const allWords = (text: string) => text.split(/\s+/).filter(Boolean);
