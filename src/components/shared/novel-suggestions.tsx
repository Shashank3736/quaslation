import { RecommendedNovels } from '@/components/shared/recommended-novels'

interface NovelSuggestionsProps {
  currentNovelId: number
}

export default async function NovelSuggestions({
  currentNovelId,
}: NovelSuggestionsProps) {
  return <RecommendedNovels currentNovelId={currentNovelId} title="You might also enjoy" variant="editorial" limit={2} columns={2} embedded compact headingId="suggestions-heading" />
}
