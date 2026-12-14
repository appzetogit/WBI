import React, { useEffect, useState } from 'react';
import Header from '../../../components/layout/Header';
import SearchBar from './SearchBar';

const ALWAYS_SHOW_ABOVE = 80; // px from the top of the page
const MIN_MOVE = 6; // ignore finger jitter

/** True while the customer is moving down the page. */
const useHideOnScrollDown = () => {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (y < ALWAYS_SHOW_ABOVE) setHidden(false);
      else if (Math.abs(y - last) < MIN_MOVE) return;
      else setHidden(y > last);
      last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return hidden;
};

/**
 * Header that stays put, with a search bar that slides away under it.
 * The search bar only moves (its space is kept), so the page never jumps.
 */
const HomeTopBar = ({ location, onLocationClick, onSearchClick }) => {
  const searchHidden = useHideOnScrollDown();

  return (
    <div className="sticky top-0 z-50 pointer-events-none">
      <div className="relative z-10 max-w-lg lg:max-w-2xl mx-auto w-full pointer-events-auto">
        <Header location={location} onLocationClick={onLocationClick} />
      </div>
      <div
        className={`relative z-0 bg-white/95 backdrop-blur-md border-b border-[#E2E8F0]/70 rounded-b-[24px] sm:rounded-b-[32px] shadow-[0_8px_20px_rgba(15,23,42,0.04)] transition-all duration-300 ${
          searchHidden ? '-translate-y-full opacity-0 invisible' : 'translate-y-0 pointer-events-auto'
        }`}
      >
        <div className="max-w-lg lg:max-w-2xl mx-auto w-full pt-0.5 pb-2.5">
          <SearchBar onInputClick={onSearchClick} />
        </div>
      </div>
    </div>
  );
};

export default HomeTopBar;
