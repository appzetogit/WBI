import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FiChevronLeft, FiChevronDown, FiSearch, FiMessageCircle, FiMail, FiPhone,
  FiChevronRight, FiBook, FiUser, FiClock, FiSend, FiX
} from 'react-icons/fi';
import { toast } from 'react-hot-toast';
import api from '../../../../services/api';
import SubmitBar from '../../../../components/common/SubmitBar';

const HelpSupport = () => {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [showContactForm, setShowContactForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [supportInfo, setSupportInfo] = useState({
    email: 'support@WBI.com',
    phone: '',
    whatsapp: ''
  });

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const response = await api.get('/public/config');
        if (response.data?.success && response.data?.settings) {
          const { supportEmail, supportPhone, supportWhatsapp } = response.data.settings;
          setSupportInfo({
            email: supportEmail || 'support@WBI.com',
            phone: supportPhone || '',
            whatsapp: supportWhatsapp || ''
          });
        }
      } catch (error) {
        console.error('Failed to fetch support settings:', error);
      }
    };
    fetchSettings();
  }, []);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    subject: '',
    message: ''
  });

  // FAQ Categories
  const categories = [
    {
      id: 'booking',
      title: 'Booking & Services',
      icon: FiBook,
      questions: [
        {
          q: 'How do I book a service?',
          a: 'Navigate to the home page, select your desired service category, choose a service provider, select time slot, and confirm booking.'
        },
        {
          q: 'Can I cancel or reschedule my booking?',
          a: 'Yes, you can cancel or reschedule your booking from the My Bookings page up to 2 hours before the scheduled time.'
        },
        {
          q: 'What payment methods are accepted?',
          a: 'We accept all major payment methods including UPI, Credit/Debit cards, Net Banking, and Wallets.'
        },
      ]
    },
    {
      id: 'payment',
      title: 'Payments & Wallet',
      icon: FiClock,
      questions: [
        {
          q: 'How do I add money to my wallet?',
          a: 'Go to Wallet page, click on "Add Money", enter amount, and complete the payment using your preferred method.'
        },
        {
          q: 'Is my payment information secure?',
          a: 'Yes, we use industry-standard encryption and never store your complete card details on our servers.'
        },
        {
          q: 'How long does refund take?',
          a: 'Refunds are processed within 5-7 business days and will be credited to your original payment method or wallet.'
        },
      ]
    },
    {
      id: 'account',
      title: 'Account & Profile',
      icon: FiUser,
      questions: [
        {
          q: 'How do I update my profile?',
          a: 'Go to Account page, tap on the edit icon next to your name, update your details, and save changes.'
        },
        {
          q: 'How do I change my phone number?',
          a: 'Phone number can be changed from Settings > Update Phone Number. OTP verification will be required.'
        },
        {
          q: 'Can I delete my account?',
          a: 'Yes, you can request account deletion from Settings > Account Management > Delete Account.'
        },
      ]
    },
  ];

  // Quick actions
  const quickActions = [
    {
      id: 'chat',
      title: 'WhatsApp Chat',
      subtitle: 'Chat with our support team',
      icon: FiMessageCircle,
      action: () => {
        if (supportInfo.whatsapp) {
          const cleanNumber = supportInfo.whatsapp.replace(/\D/g, '');
          window.location.href = `whatsapp://send?phone=${cleanNumber}`;
        } else {
          toast('WhatsApp support is currently unavailable');
        }
      }
    },
    {
      id: 'email',
      title: 'Email Us',
      subtitle: supportInfo.email,
      icon: FiMail,
      action: () => {
        window.location.href = `mailto:${supportInfo.email}`;
      }
    },
    {
      id: 'call',
      title: 'Call Us',
      subtitle: supportInfo.phone || 'Not Available',
      icon: FiPhone,
      action: () => {
        if (supportInfo.phone) {
          window.location.href = `tel:${supportInfo.phone}`;
        } else {
          toast('Phone support is currently unavailable');
        }
      }
    },
  ];

  const handleContactSubmit = async (e) => {
    e.preventDefault();

    if (!formData.name || !formData.email || !formData.subject || !formData.message) {
      toast.error('Please fill all fields');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/users/support/tickets', {
        name: formData.name,
        email: formData.email,
        subject: formData.subject,
        message: formData.message,
        category: 'Other'
      });
      if (res.data?.success) {
        toast.success(
          res.data.message ||
            `Ticket ${res.data.data?.ticketNumber || ''} submitted. We'll get back to you soon.`
        );
        setShowContactForm(false);
        setFormData({ name: '', email: '', subject: '', message: '' });
      } else {
        toast.error(res.data?.message || 'Failed to submit');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit support request');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredQuestions = categories.flatMap(cat =>
    cat.questions.filter(q =>
      searchQuery === '' ||
      q.q.toLowerCase().includes(searchQuery.toLowerCase()) ||
      q.a.toLowerCase().includes(searchQuery.toLowerCase())
    ).map(q => ({ ...q, category: cat.title }))
  );

  const rowClass = 'w-full flex items-center gap-3 px-3 py-3 text-left active:bg-slate-50';
  const card = 'bg-white rounded-2xl border border-slate-100 divide-y divide-slate-100 overflow-hidden';
  const sectionTitle = 'text-card font-bold text-[#0F172A] mb-2';
  const rowIcon = 'w-9 h-9 rounded-full bg-[#10AFA5]/10 text-[#10AFA5] flex items-center justify-center shrink-0';

  return (
    <div className="min-h-screen bg-gray-50 pb-6">
      <div className="sticky top-0 z-30 bg-white border-b border-slate-100">
        <header className="h-14 px-4 flex items-center gap-2">
          <button type="button" onClick={() => navigate(-1)} aria-label="Back" className="p-2 -ml-2 text-[#0F172A]">
            <FiChevronLeft className="w-5 h-5" />
          </button>
          <h1 className="text-title font-bold text-[#0F172A] truncate">Help & Support</h1>
        </header>
        <div className="px-4 pb-3">
          <div className="relative">
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              aria-label="Search for help"
              placeholder="Search for help..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-11 pl-9 pr-10 rounded-xl bg-slate-100 text-card text-[#0F172A] placeholder:text-slate-500 focus:ring-2 focus:ring-[#10AFA5]/30 outline-none"
            />
            {searchQuery && (
              <button type="button" onClick={() => setSearchQuery('')} aria-label="Clear search" className="absolute right-1 top-1/2 -translate-y-1/2 p-2 text-slate-500">
                <FiX className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      <main className="px-4 pt-4 space-y-5">
        {searchQuery !== '' && (
          <section>
            <h2 className={sectionTitle}>Search results ({filteredQuestions.length})</h2>
            {filteredQuestions.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-100 p-5 text-center">
                <p className="text-card text-slate-700 break-words">No results for "{searchQuery}"</p>
                <p className="text-body text-slate-500 mt-1">Try different words or contact us below</p>
              </div>
            ) : (
              <div className={card}>
                {filteredQuestions.map((item) => (
                  <div key={item.q} className="px-3 py-3">
                    <p className="text-caption font-bold text-[#0A8D84]">{item.category}</p>
                    <p className="text-card font-bold text-[#0F172A] mt-0.5">{item.q}</p>
                    <p className="text-body text-slate-600 mt-1">{item.a}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        <section>
          <h2 className={sectionTitle}>Contact us</h2>
          <div className={card}>
            {quickActions.map(action => {
              let href = null;
              if (action.id === 'chat' && supportInfo.whatsapp) {
                href = `whatsapp://send?phone=${supportInfo.whatsapp.replace(/\D/g, '')}`;
              } else if (action.id === 'email' && supportInfo.email) {
                href = `mailto:${supportInfo.email}`;
              } else if (action.id === 'call' && supportInfo.phone) {
                href = `tel:${supportInfo.phone.replace(/[^\d+]/g, '')}`;
              }

              const Component = href ? 'a' : 'button';

              return (
                <Component
                  key={action.id}
                  {...(href ? { href } : { type: 'button', onClick: action.action })}
                  className={rowClass}
                >
                  <span className={rowIcon}>
                    <action.icon className="w-4 h-4" />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-card font-bold text-[#0F172A]">{action.title}</span>
                    <span className="block text-body text-slate-500 break-all">{action.subtitle}</span>
                  </span>
                  <FiChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </Component>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setShowContactForm(true)}
            className="mt-3 w-full h-12 rounded-2xl bg-[#10AFA5] text-white text-card font-bold flex items-center justify-center gap-2 shadow-md shadow-[#10AFA5]/15 active:scale-[0.98]"
          >
            <FiSend className="w-4 h-4" />
            Submit a request
          </button>
        </section>

        {searchQuery === '' && (
          <section>
            <h2 className={sectionTitle}>Browse by category</h2>
            <div className={card}>
              {categories.map(category => {
                const open = selectedCategory === category.id;
                return (
                  <div key={category.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedCategory(open ? null : category.id)}
                      aria-expanded={open}
                      className={rowClass}
                    >
                      <span className={rowIcon}>
                        <category.icon className="w-4 h-4" />
                      </span>
                      <span className="flex-1 text-card font-bold text-[#0F172A]">{category.title}</span>
                      <FiChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
                    </button>
                    {open && (
                      <div className="px-3 pb-3 space-y-3">
                        {category.questions.map((item) => (
                          <div key={item.q}>
                            <p className="text-body font-bold text-[#0F172A]">{item.q}</p>
                            <p className="text-body text-slate-600 mt-0.5">{item.a}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {showContactForm && (
        <div className="fixed inset-0 z-50 bg-white overflow-y-auto max-w-[480px] mx-auto">
          <header className="sticky top-0 z-40 bg-white border-b border-slate-100 h-14 px-4 flex items-center gap-2">
            <button type="button" onClick={() => setShowContactForm(false)} aria-label="Back" className="p-2 -ml-2 text-[#0F172A]">
              <FiChevronLeft className="w-5 h-5" />
            </button>
            <h2 className="text-title font-bold text-[#0F172A]">Submit a request</h2>
          </header>
          <form onSubmit={handleContactSubmit} className="p-4 space-y-4">
            <label className="block">
              <span className="block text-body font-bold text-[#0F172A] mb-1.5">Name</span>
              <input
                required
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                name="name"
                className="w-full px-4 py-3 rounded-xl border border-slate-200 text-card text-[#0F172A] placeholder:text-slate-400 focus:border-[#10AFA5] focus:ring-2 focus:ring-[#10AFA5]/20 outline-none"
                placeholder="Your name"
              />
            </label>
            <label className="block">
              <span className="block text-body font-bold text-[#0F172A] mb-1.5">Email</span>
              <input
                required
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                name="email"
                className="w-full px-4 py-3 rounded-xl border border-slate-200 text-card text-[#0F172A] placeholder:text-slate-400 focus:border-[#10AFA5] focus:ring-2 focus:ring-[#10AFA5]/20 outline-none"
                placeholder="your.email@example.com"
              />
            </label>
            <label className="block">
              <span className="block text-body font-bold text-[#0F172A] mb-1.5">Subject</span>
              <input
                required
                type="text"
                value={formData.subject}
                onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                name="subject"
                className="w-full px-4 py-3 rounded-xl border border-slate-200 text-card text-[#0F172A] placeholder:text-slate-400 focus:border-[#10AFA5] focus:ring-2 focus:ring-[#10AFA5]/20 outline-none"
                placeholder="Brief description of your issue"
              />
            </label>
            <label className="block">
              <span className="block text-body font-bold text-[#0F172A] mb-1.5">Message</span>
              <textarea
                required
                name="message"
                value={formData.message}
                onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                rows={5}
                className="w-full px-4 py-3 rounded-xl border border-slate-200 text-card text-[#0F172A] placeholder:text-slate-400 focus:border-[#10AFA5] focus:ring-2 focus:ring-[#10AFA5]/20 outline-none resize-none"
                placeholder="Describe your issue in detail..."
              />
            </label>
            <SubmitBar busy={submitting} label="Submit request" />
          </form>
        </div>
      )}
    </div>
  );
};

export default HelpSupport;
