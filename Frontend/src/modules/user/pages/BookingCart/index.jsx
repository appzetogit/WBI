import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { FiChevronLeft, FiShoppingCart, FiTrash2 } from 'react-icons/fi';
import api from '../../../../services/api';
import { calculateCharges } from '../OneTimeServicePackages/charges';
import { itemCount, itemsTotal, packagesPath, removeCart, useBookingCarts } from '../../services/bookingCart';

const rupees = (n) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

// One card for each service, booked separately
const BookingCart = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const carts = useBookingCarts();
  const [pricing, setPricing] = useState({}); // each service has its own charges

  useEffect(() => {
    carts.forEach(({ slug }) => {
      api.get(`/one-time-services/${slug}/detail`)
        .then((res) => setPricing((all) => ({ ...all, [slug]: res.data.pricing })))
        .catch(() => {});
    });
  }, []);

  return (
    <div className="min-h-screen bg-[#F8FCFC] pb-6">
      <header className="h-14 px-4 flex items-center gap-2 sticky top-0 z-10 bg-white border-b border-slate-100">
        <button type="button" onClick={() => navigate(-1)} aria-label="Back" className="p-2 -ml-2 text-[#0F172A]">
          <FiChevronLeft className="w-5 h-5" />
        </button>
        <h1 className="text-title font-bold text-[#0F172A]">Your cart</h1>
      </header>

      {carts.length === 0 ? (
        <div className="px-6 pt-24 text-center">
          <FiShoppingCart className="w-10 h-10 mx-auto text-slate-300" />
          <p className="mt-4 text-title font-bold text-[#0F172A]">Your cart is empty</p>
          <p className="mt-1 text-body text-slate-500">Pick a service to get started.</p>
          <button type="button" onClick={() => navigate('/user/services')} className="mt-6 h-12 px-8 rounded-2xl bg-[#10AFA5] text-white text-card font-bold">
            Browse services
          </button>
        </div>
      ) : (
        <div className="p-4 space-y-4">
          {carts.length > 1 && <p className="text-body text-slate-500">Each service is booked separately.</p>}
          {carts.map((cart) => {
            const total = itemsTotal(cart);
            const charges = pricing[cart.slug] ? calculateCharges(total, pricing[cart.slug]) : null;
            const count = itemCount(cart);

            return (
              <section key={cart.slug} aria-label={cart.serviceName} className="bg-white rounded-2xl border border-slate-100 p-4">
                <div className="flex items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <h2 className="text-card font-bold text-[#0F172A]">{cart.serviceName}</h2>
                    <p className="text-caption text-slate-500">
                      {[cart.brandName, `${count} ${count === 1 ? 'item' : 'items'}`].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <button type="button" onClick={() => removeCart(cart.slug)} aria-label={`Remove ${cart.serviceName}`} className="p-2 -mt-2 -mr-2 text-slate-400">
                    <FiTrash2 className="w-4 h-4" />
                  </button>
                </div>

                <ul className="mt-3 space-y-1">
                  {cart.items.map((item) => (
                    <li key={item.id} className="flex justify-between gap-3 text-body text-slate-600">
                      <span className="min-w-0">{item.name}{item.qty > 1 ? ` × ${item.qty}` : ''}</span>
                      <span>{rupees(item.price * item.qty)}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-3 pt-3 border-t border-slate-100 flex justify-between items-baseline">
                  <span className="text-body text-slate-500">{charges ? 'Total with GST and fees' : 'Services total'}</span>
                  <span className="text-title font-bold text-[#0F172A]">{rupees(charges ? charges.total : total)}</span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-3">
                  <button type="button" onClick={() => (location.state?.fromPackages === cart.slug ? navigate(-1) : navigate(packagesPath(cart)))} className="h-11 rounded-xl border border-slate-200 text-body font-bold text-[#0F172A]">
                    Add more
                  </button>
                  <button type="button" onClick={() => navigate(`/user/cart/${cart.slug}`, { state: { fromPackages: location.state?.fromPackages === cart.slug } })} className="h-11 rounded-xl bg-[#10AFA5] text-white text-body font-bold">
                    Book
                  </button>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default BookingCart;
