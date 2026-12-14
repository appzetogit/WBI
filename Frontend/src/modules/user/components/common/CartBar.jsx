import React from 'react';
import { useNavigate } from 'react-router-dom';
import { FiChevronRight } from 'react-icons/fi';
import { itemCount, itemsTotal, useBookingCarts } from '../../services/bookingCart';

// "View cart" strip shown while the customer browses
const CartBar = ({ aboveNav }) => {
  const navigate = useNavigate();
  const carts = useBookingCarts();
  if (carts.length === 0) return null;
  const count = carts.reduce((sum, cart) => sum + itemCount(cart), 0);
  const total = carts.reduce((sum, cart) => sum + itemsTotal(cart), 0);

  return (
    <div className={`fixed left-0 right-0 max-w-[480px] mx-auto z-40 bg-white border-t border-slate-100 px-3 pt-2 ${aboveNav ? 'bottom-[calc(62px+env(safe-area-inset-bottom))] pb-2' : 'bottom-0 pb-[calc(8px+env(safe-area-inset-bottom))]'}`}>
      <button
        type="button"
        onClick={() => navigate('/user/cart')}
        className="w-full h-12 px-4 rounded-xl bg-[#10AFA5] text-white flex items-center justify-between gap-3 text-left active:scale-[0.99]"
      >
        <span className="min-w-0">
          <span className="block text-card font-bold leading-tight">
            {count} {count === 1 ? 'item' : 'items'} · ₹{total.toLocaleString('en-IN')}
          </span>
          <span className="block text-caption text-white/85 truncate">{carts.length === 1 ? carts[0].serviceName : `${carts.length} services`}</span>
        </span>
        <span className="shrink-0 flex items-center gap-1 text-card font-bold">
          View cart <FiChevronRight className="w-4 h-4" />
        </span>
      </button>
    </div>
  );
};

export default CartBar;
