import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FaStar } from 'react-icons/fa';
import engineerService from '../../../../services/engineerService';
import PageHeader from '../../components/common/PageHeader';

const Stars = ({ value }) => (
  <span className="flex gap-0.5" aria-label={`${value} out of 5`}>
    {[1, 2, 3, 4, 5].map((n) => (
      <FaStar key={n} className={`w-3.5 h-3.5 ${n <= Math.round(value) ? 'text-orange-400' : 'text-gray-200'}`} />
    ))}
  </span>
);

const Ratings = () => {
  const navigate = useNavigate();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['engineerRatings'],
    queryFn: () => engineerService.getMyRatings(),
  });

  const { average = 0, total = 0, reviews = [] } = data?.data || {};

  return (
    <div className="min-h-screen bg-[#F8FCFC]">
      <div className="sticky top-0 z-30">
        <PageHeader title="Ratings & Reviews" onBack={() => navigate(-1)} />
      </div>

      <main className="px-4 py-3 space-y-3">
        {isLoading ? (
          [1, 2, 3].map((n) => <div key={n} className="h-20 bg-white rounded-2xl animate-pulse" />)
        ) : isError ? (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-5 py-8 text-center">
            <p className="text-body text-gray-500">Couldn't load your reviews.</p>
            <button onClick={() => refetch()} className="mt-2 text-body font-bold text-teal-600">Try again</button>
          </div>
        ) : (
          <>
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 flex items-center gap-4">
              <p className="text-3xl font-extrabold text-gray-900">{average.toFixed(1)}</p>
              <div>
                <Stars value={average} />
                <p className="text-caption text-gray-500 mt-1">{total} {total === 1 ? 'review' : 'reviews'}</p>
              </div>
            </div>

            {reviews.length === 0 ? (
              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-5 py-8 text-center">
                <h2 className="text-card font-bold text-gray-900">No reviews yet</h2>
                <p className="text-body text-gray-500 mt-0.5">Reviews from customers appear here after your jobs.</p>
              </div>
            ) : (
              reviews.map((review) => (
                <div key={review.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-body font-bold text-gray-900 truncate">{review.from}</p>
                    <Stars value={review.rating} />
                  </div>
                  <p className="text-caption text-gray-400">
                    {review.service} · {new Date(review.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </p>
                  {review.text && <p className="text-body text-gray-600 mt-1">{review.text}</p>}
                </div>
              ))
            )}
          </>
        )}
      </main>
    </div>
  );
};

export default Ratings;
