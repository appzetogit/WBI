import { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  FiHome, FiBarChart2, FiShoppingBag, FiMapPin, FiAlertCircle, FiZap, FiTrash2, FiInbox,
  FiUser, FiBriefcase, FiTool, FiCpu, FiGlobe, FiCreditCard, FiDollarSign, FiRotateCcw,
  FiGrid, FiPackage, FiBox, FiLayout, FiGift, FiStar, FiSettings, FiShield, FiMap, FiLayers,
  FiChevronDown, FiChevronRight, FiSearch, FiX, FiPocket
} from "react-icons/fi";
import { ADMIN_NAV } from "../../config/adminNav";
import { hasAdminPermission } from "../../utils/adminPermissions";
import Logo from "../../../../components/common/Logo";
import dashboardService from "../../services/dashboardService";

const iconMap = {
  Dashboard: FiHome,
  "Reports & Analytics": FiBarChart2,
  Bookings: FiShoppingBag,
  "Live Tracking": FiMapPin,
  Disputes: FiAlertCircle,
  "One-Time Services": FiZap,
  "Scrap Items": FiTrash2,
  Enquiries: FiInbox,
  Customers: FiUser,
  Vendors: FiBriefcase,
  Workers: FiTool,
  Engineers: FiCpu,
  B2B: FiGlobe,
  Payments: FiCreditCard,
  Wallets: FiPocket,
  Settlements: FiDollarSign,
  Refunds: FiRotateCcw,
  Services: FiGrid,
  "Vendor Catalog": FiBox,
  Plans: FiPackage,
  "Website Content": FiLayout,
  "Banners & Offers": FiGift,
  Reviews: FiStar,
  Settings: FiSettings,
  "Access Control": FiShield,
  Locations: FiMap,
  "Templates & Automation": FiLayers,
};

const getAdminUser = () => {
  try {
    const data = JSON.parse(sessionStorage.getItem("adminData") || localStorage.getItem("adminData") || "{}");
    return { name: data.name || "Admin", detail: data.email || String(data.role || "admin").replace(/_/g, " ") };
  } catch {
    return { name: "Admin", detail: "admin" };
  }
};

const isUnder = (pathname, prefix) => pathname === prefix || pathname.startsWith(prefix + "/");

// Only what this admin's permissions allow (the API enforces the same rules).
const getVisibleNav = () =>
  ADMIN_NAV.map((section) => {
    if (!section.items) return hasAdminPermission(section.perm) ? section : null;
    let heading = null;
    let lastShownHeading = null;
    const items = [];
    section.items.forEach((entry) => {
      heading = entry.heading || heading;
      if (!hasAdminPermission(entry.perm)) return;
      // Keep the sub-heading even when its first item is hidden
      items.push({ ...entry, group: heading, heading: heading !== lastShownHeading ? heading : null });
      lastShownHeading = heading;
    });
    return items.length ? { ...section, items } : null;
  }).filter(Boolean);

// The most specific link wins, so /admin/bookings/tracking doesn't also light up "All Bookings"
const findActive = (nav, pathname) => {
  let best = null;
  let bestLength = 0;
  nav.forEach((section) => {
    (section.items || [section]).forEach((entry) => {
      [entry.to, entry.match].forEach((prefix) => {
        if (prefix && isUnder(pathname, prefix) && prefix.length > bestLength) {
          best = { section: section.title, entry };
          bestLength = prefix.length;
        }
      });
    });
  });
  return best;
};

// Every word typed must appear in the label, its section or its keywords
const searchNav = (nav, query) => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return nav
    .flatMap((section) =>
      (section.items || [{ ...section, label: section.title }]).map((entry) => ({
        ...entry,
        path: [section.group, section.items && section.title, section.items && entry.group].filter(Boolean).join(" › "),
      })))
    .filter((entry) => {
      const text = `${entry.label} ${entry.path} ${entry.keywords || ""}`.toLowerCase();
      return words.every((word) => text.includes(word));
    })
    // Matches on the page's own name come first
    .sort((a, b) =>
      Number(b.label.toLowerCase().includes(words[0])) - Number(a.label.toLowerCase().includes(words[0])));
};

const AdminSidebar = ({ isOpen, onClose }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [expandedItems, setExpandedItems] = useState({});
  const [query, setQuery] = useState("");
  const [highlighted, setHighlighted] = useState(0);
  const searchRef = useRef(null);
  const [counts, setCounts] = useState({
    bookings: 0,
    vendors: 0,
    workers: 0,
    engineers: 0,
    b2b: 0,
    disputes: 0,
    withdrawals: 0,
    pendingSettlements: 0,
    scraps: 0
  });

  const nav = getVisibleNav();
  const active = findActive(nav, location.pathname);
  const results = searchNav(nav, query);
  const adminUser = getAdminUser();

  // Fetch pending counts for badges
  useEffect(() => {
    const fetchCounts = async () => {
      try {
        const response = await dashboardService.getStats();
        if (response.success && response.data?.stats) {
          const stats = response.data.stats;
          setCounts({
            bookings: stats.pendingBookings || 0,
            vendors: stats.pendingVendors || 0,
            workers: stats.pendingWorkers || 0,
            engineers: stats.pendingEngineers || 0,
            b2b: stats.pendingB2B || 0,
            disputes: stats.openDisputes || 0,
            withdrawals: stats.pendingWithdrawals || 0,
            pendingSettlements: stats.pendingSettlements || 0,
            scraps: stats.pendingScraps || 0
          });
        }
      } catch (error) {
        console.error("Error fetching sidebar counts:", error);
      }
    };

    fetchCounts();
    // Refresh every 30 seconds
    const interval = setInterval(fetchCounts, 30000);
    return () => clearInterval(interval);
  }, []);

  // Auto-close sidebar on mobile when route changes
  useEffect(() => {
    // Only close if screen is small (mobile)
    if (window.innerWidth < 1024) {
      onClose();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]); // Remove onClose to prevent re-triggering when parent re-renders

  // Open the section that holds the current page
  useEffect(() => {
    if (active?.section) {
      setExpandedItems({ [active.section]: true });
    }
  }, [active?.section, location.pathname]);

  // Keep the current page's link in view, once its section has finished opening
  useEffect(() => {
    const timer = setTimeout(() => {
      document
        .querySelectorAll('[data-nav-current="true"]')
        .forEach((node) => node.scrollIntoView({ block: "nearest", behavior: "smooth" }));
    }, 300);
    return () => clearTimeout(timer);
  }, [location.pathname, isOpen]);

  // Cmd/Ctrl + K jumps to the menu search
  useEffect(() => {
    const onKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const toggleExpand = (title) => {
    setExpandedItems((prev) => ({ [title]: !prev[title] }));
  };

  const openEntry = (entry) => {
    // Land on withdrawals when that is the only thing waiting
    const to =
      entry.to === "/admin/vendors/settlements/pending" &&
      counts.pendingSettlements === 0 &&
      counts.withdrawals > 0
        ? "/admin/vendors/settlements/withdrawals"
        : entry.to;
    setQuery("");
    navigate(to);
    if (window.innerWidth < 1024) {
      onClose();
    }
  };

  const handleSearchKeyDown = (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlighted((i) => Math.min(i + 1, results.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlighted((i) => Math.max(i - 1, 0));
    } else if (event.key === "Enter" && results[highlighted]) {
      openEntry(results[highlighted]);
      event.currentTarget.blur();
    } else if (event.key === "Escape") {
      setQuery("");
      event.currentTarget.blur();
    }
  };

  const getBadges = (entry) =>
    (entry.badges || []).map(([key, tone, label]) => ({ value: counts[key], tone, label }));

  // A section shows one total per colour, with the breakdown on hover
  const getSectionBadges = (section) => {
    const badges = (section.items || [section]).flatMap(getBadges).filter((b) => b.value > 0);
    return ["red", "orange"].map((tone) => {
      const same = badges.filter((b) => b.tone === tone);
      return {
        tone,
        value: same.reduce((sum, b) => sum + b.value, 0),
        label: same.map((b) => `${b.value} ${b.label}`).join(", "),
      };
    });
  };

  const renderBadges = (badges, compact = false) => {
    const visible = badges.filter((b) => b.value > 0);
    if (visible.length === 0) return null;
    return (
      <div className="flex items-center gap-1 shrink-0">
        {visible.map((b, idx) => (
          <span
            key={idx}
            title={compact ? `${b.value} ${b.label}` : b.label}
            className={`${b.tone === 'orange' ? 'bg-orange-500' : 'bg-red-500'} text-white text-[10px] font-bold ${compact ? 'h-4 min-w-[18px]' : 'min-w-[20px] py-0.5'} px-1.5 flex items-center justify-center rounded-full`}
          >
            {b.value > 99 ? '99+' : b.value}
          </span>
        ))}
      </div>
    );
  };

  // A link inside an open section, or a search result
  const renderEntry = (entry, { isCurrent, path, onMouseEnter } = {}) => (
    <div
      onClick={() => openEntry(entry)}
      onMouseEnter={onMouseEnter}
      className={`
        px-3 py-2 text-[13px] leading-snug rounded-lg transition-colors cursor-pointer flex justify-between items-center gap-2
        ${isCurrent
          ? "bg-slate-700 text-white font-semibold"
          : "text-slate-400 hover:bg-slate-700/50 hover:text-white font-medium"
        }
      `}>
      <span className="min-w-0">
        <span className="block truncate">{entry.label}</span>
        {path && <span className="block truncate text-[11px] font-normal text-slate-500">{path}</span>}
      </span>
      {renderBadges(getBadges(entry), true)}
    </div>
  );

  const renderSection = (section, index) => {
    const startsGroup = section.group !== nav[index - 1]?.group;
    const Icon = iconMap[section.title] || FiHome;
    const hasItems = Boolean(section.items);
    const isExpanded = expandedItems[section.title];
    const isCurrent = active?.section === section.title;

    return (
      <div key={section.title} className="mb-0.5">
        {startsGroup && (
          <p className="px-3 pt-4 pb-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
            {section.group}
          </p>
        )}
        <div
          data-nav-current={!hasItems && isCurrent}
          className={`
            flex items-center gap-2.5 px-3 py-2 rounded-lg transition-colors duration-150 cursor-pointer
            ${isCurrent
              ? "bg-primary-600 text-white shadow-sm"
              : "text-slate-300 hover:bg-slate-700/60 hover:text-white"
            }
          `}
          onClick={() => (hasItems ? toggleExpand(section.title) : openEntry(section))}>
          <Icon
            className={`text-[17px] flex-shrink-0 ${isCurrent ? "text-white" : "text-slate-400"}`}
          />
          <span className="font-medium flex-1 text-sm truncate">{section.title}</span>

          <div className="flex items-center gap-1.5 shrink-0">
            {renderBadges(getSectionBadges(section))}

            {hasItems && (
              <motion.div
                animate={{ rotate: isExpanded ? 180 : 0 }}
                transition={{ duration: 0.2 }}>
                <FiChevronDown className={`text-sm ${isCurrent ? "text-white/80" : "text-slate-400"}`} />
              </motion.div>
            )}
          </div>
        </div>

        <AnimatePresence>
          {hasItems && isExpanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden">
              <div className="ml-4 mt-1 pl-3 border-l border-slate-700 space-y-0.5">
                {section.items.map((entry) => (
                  <div key={entry.to} data-nav-current={active?.entry.to === entry.to}>
                    {entry.heading && (
                      <p className="px-3 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        {entry.heading}
                      </p>
                    )}
                    {renderEntry(entry, { isCurrent: active?.entry.to === entry.to })}
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  // Sidebar content
  const renderSidebar = (inputRef) => (
    <div className="h-full w-full flex flex-col bg-slate-800">
      {/* Header Section */}
      <div className="px-4 py-4 border-b border-slate-700/80 bg-slate-900">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <Logo onDark className="h-7 w-7" />
            <div className="flex-1 min-w-0">
              <h2 className="font-bold text-white text-base tracking-tight truncate">
                WBI Admin
              </h2>
              <p className="text-[11px] text-slate-400 truncate" title="Wetzel Barron Innovation">
                Wetzel Barron Innovation
              </p>
            </div>
          </div>

          {/* Close Button - Mobile Only */}
          <button
            onClick={onClose}
            className="p-2 hover:bg-white/10 rounded-lg transition-colors flex-shrink-0 lg:hidden cursor-pointer"
            aria-label="Close sidebar">
            <FiX className="text-xl text-gray-300" />
          </button>
        </div>
      </div>

      {/* Menu search */}
      <div className="px-3 pt-3">
        <div className="relative">
          <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setHighlighted(0);
            }}
            onKeyDown={handleSearchKeyDown}
            placeholder="Search menu..."
            aria-label="Search menu"
            className="w-full rounded-lg bg-slate-700/60 border border-slate-600 pl-9 pr-12 py-2 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-primary-600"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer">
              <FiX />
            </button>
          ) : (
            <kbd className="hidden lg:block absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 border border-slate-600 rounded px-1.5 py-0.5 pointer-events-none">
              {navigator.platform.startsWith("Mac") ? "⌘K" : "Ctrl K"}
            </kbd>
          )}
        </div>
      </div>

      {/* Navigation Menu */}
      <nav className="flex-1 overflow-y-auto px-3 pt-1 pb-3 scrollbar-admin">
        {!query.trim() ? (
          nav.map(renderSection)
        ) : results.length ? (
          results.map((entry, index) => (
            <div key={entry.to}>
              {renderEntry(entry, {
                isCurrent: index === highlighted,
                path: entry.path,
                onMouseEnter: () => setHighlighted(index),
              })}
            </div>
          ))
        ) : (
          <p className="px-3 py-4 text-sm text-slate-400">No menu item matches "{query}".</p>
        )}
      </nav>

      {/* Signed-in admin */}
      <button
        type="button"
        onClick={() => openEntry({ to: "/admin/settings" })}
        className="flex items-center gap-3 px-4 py-3 border-t border-slate-700/80 bg-slate-900 text-left hover:bg-slate-700/50 transition-colors cursor-pointer">
        <span className="h-9 w-9 shrink-0 rounded-full bg-primary-600 text-white text-sm font-bold flex items-center justify-center uppercase">
          {adminUser.name.charAt(0)}
        </span>
        <span className="flex-1 min-w-0">
          <span className="block truncate text-sm font-semibold text-white">{adminUser.name}</span>
          <span className="block truncate text-[11px] text-slate-400">{adminUser.detail}</span>
        </span>
        <FiChevronRight className="text-slate-400 shrink-0" />
      </button>
    </div>
  );

  return (
    <>
      {/* Mobile: Overlay Backdrop */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 z-[99998] lg:hidden backdrop-blur-sm"
          />
        )}
      </AnimatePresence>

      {/* Sidebar - Mobile Drawer */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            exit={{ x: "-100%" }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            className="fixed left-0 top-0 bottom-0 w-[280px] z-[99999] lg:hidden shadow-2xl"
          >
            {renderSidebar()}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sidebar - Desktop Fixed */}
      <div
        className="hidden lg:flex fixed left-0 top-0 bottom-0 z-30"
        style={{ width: '278px' }}
      >
        {renderSidebar(searchRef)}
      </div>
    </>
  );
};

export default AdminSidebar;

