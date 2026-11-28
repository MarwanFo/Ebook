import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { ExploreBooksQueryDto } from '@bookflow/shared-types';
import { booksApi } from '../services/books-api';

export function useExploreBooks(query: ExploreBooksQueryDto = {}) {
  return useQuery({
    queryKey: ['explore-books', query],
    queryFn: () => booksApi.exploreBooks(query),
    staleTime: 1000 * 60 * 5, // 5 minutes
  });
}

export function useInfiniteExploreBooks(query: Omit<ExploreBooksQueryDto, 'page'> = {}) {
  return useInfiniteQuery({
    queryKey: ['explore-books-infinite', query],
    queryFn: ({ pageParam }) =>
      booksApi.exploreBooks({
        ...query,
        page: pageParam,
        limit: query.limit ?? 48,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => lastPage.nextPage ?? undefined,
    staleTime: 1000 * 60 * 5,
  });
}
