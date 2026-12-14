import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

// Scroll position of each history entry. Module level so it survives remounts.
const positions = new Map();
const MAX_WAIT_MS = 8000;
const SETTLE_MS = 600;

/**
 * All user pages share the window scroll, so without this a new page opens
 * wherever the previous one was. New pages start at the top; going back or
 * forward returns to where that page was left.
 */
const ScrollManager = () => {
  const { pathname, key } = useLocation();
  const navigationType = useNavigationType();
  const previousPathname = useRef(null);

  useEffect(() => {
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    return () => {
      window.history.scrollRestoration = previous;
    };
  }, []);

  useLayoutEffect(() => {
    const pageChanged = previousPathname.current !== null && previousPathname.current !== pathname;
    previousPathname.current = pathname;

    const target = positions.get(key);
    let frame;
    let restoring = false;
    const stopRestoring = () => {
      restoring = false;
      cancelAnimationFrame(frame);
    };

    if (pageChanged && navigationType === 'POP' && target !== undefined) {
      // The page may still be loading: wait until it is tall enough, then hold
      // the position briefly because late sections shift things around.
      let deadline = performance.now() + MAX_WAIT_MS;
      let reached = false;
      restoring = true;
      const restore = () => {
        if (Math.abs(window.scrollY - target) > 1) {
          window.scrollTo({ top: target, behavior: 'instant' });
        }
        if (!reached && Math.abs(window.scrollY - target) <= 1) {
          reached = true;
          deadline = performance.now() + SETTLE_MS;
        }
        if (performance.now() < deadline) frame = requestAnimationFrame(restore);
        else restoring = false;
      };
      restore();
    } else if (pageChanged) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }

    const save = () => {
      if (!restoring) positions.set(key, window.scrollY);
    };
    window.addEventListener('scroll', save, { passive: true });
    // Never fight the user if they start scrolling while we are still waiting.
    window.addEventListener('touchstart', stopRestoring, { passive: true });
    window.addEventListener('wheel', stopRestoring, { passive: true });

    return () => {
      stopRestoring();
      window.removeEventListener('scroll', save);
      window.removeEventListener('touchstart', stopRestoring);
      window.removeEventListener('wheel', stopRestoring);
    };
  }, [pathname, key, navigationType]);

  return null;
};

export default ScrollManager;
