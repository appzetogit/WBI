import { useQuery } from '@tanstack/react-query';
import engineerService from '../../../services/engineerService';

/**
 * The one source for an engineer's rating, so the home screen, Profile and the
 * Ratings page always show the same numbers.
 */
const useEngineerRatings = () => {
  const query = useQuery({
    queryKey: ['engineerRatings'],
    queryFn: () => engineerService.getMyRatings(),
    refetchOnMount: 'always',
  });
  const { average = 0, total = 0, reviews = [] } = query.data?.data || {};

  return { ...query, average, total, reviews };
};

export default useEngineerRatings;
