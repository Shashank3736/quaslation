"use client"

import { useRouter } from 'next/navigation';
import { useCallback, useEffect } from 'react'

export const ScrollToTop = () => {
  useEffect(() => {
    window.scrollTo(0, 0)
    return () => {
      window.scrollTo(0, 0)
    }
  }, []);
  return null;
}

export const ChapterNavigation = ({ previousLink, nextLink, onPrevious, onNext }: {
  previousLink?: string;
  nextLink?: string;
  onPrevious?: () => void;
  onNext?: () => void;
}) => {
  const router = useRouter();
  const handleKeyPress = useCallback((event:KeyboardEvent) => {
    // Don't intercept arrow keys when user is in form elements or contenteditable
    const target = event.target as HTMLElement;
    if (
      event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
      document.querySelector(".reader details[open], [role=dialog]") ||
      target.closest("button, summary, [role=slider], [role=combobox]") ||
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' ||
      target.isContentEditable
    ) {
      return;
    }

    if(event.key == "ArrowLeft" && (onPrevious || previousLink)) {
      event.preventDefault();
      if (onPrevious) onPrevious();
      else if (previousLink) router.push(previousLink);
    } else if(event.key == "ArrowRight" && (onNext || nextLink)) {
      event.preventDefault();
      if (onNext) onNext();
      else if (nextLink) router.push(nextLink);
    }
  }, [previousLink, nextLink, router, onPrevious, onNext]);

  useEffect(() => {
    document.addEventListener('keydown', handleKeyPress)

    return () => {
      document.removeEventListener('keydown', handleKeyPress)
    }
  }, [handleKeyPress])
  return null
}
