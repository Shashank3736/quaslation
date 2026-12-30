import { RecommendedNovels } from '@/components/shared/recommended-novels'

interface NovelSuggestionsProps {
  currentNovelId: number
}

export default async function NovelSuggestions({ 
  currentNovelId, 
}: NovelSuggestionsProps) {
  return <RecommendedNovels currentNovelId={currentNovelId} title="You may also like" />
}
