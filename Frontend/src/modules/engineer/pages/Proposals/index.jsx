import React from 'react';
import { useNavigate } from 'react-router-dom';
import { FaFileSignature } from 'react-icons/fa';
import PageHeader from '../../components/common/PageHeader';

const Proposals = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-[#F8FCFC]">
      <div className="sticky top-0 z-30">
        <PageHeader title="Proposals Sent" onBack={() => navigate('/engineer/dashboard')} />
      </div>

      <main className="px-4 py-3">
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-5 py-8 text-center">
          <div className="w-12 h-12 rounded-full bg-teal-50 text-teal-600 flex items-center justify-center mx-auto mb-3">
            <FaFileSignature className="w-5 h-5" />
          </div>
          <h2 className="text-card font-bold text-gray-900">No proposals sent</h2>
          <p className="text-body text-gray-500 mt-0.5">Project proposals you send will appear here.</p>
          <button
            onClick={() => navigate('/engineer/jobs')}
            className="mt-4 bg-teal-600 text-white text-body font-bold px-5 py-2 rounded-xl"
          >
            Browse Jobs
          </button>
        </div>
      </main>
    </div>
  );
};

export default Proposals;
