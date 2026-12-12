import React, { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { rememberReturnTo, forgetReturnTo } from '../../utils/returnTo';

/**
 * Protected Route Component
 * Checks if user is authenticated before allowing access
 */
const ProtectedRoute = ({ children, userType = 'user', redirectTo = null }) => {
  const location = useLocation();
  const [isAuthenticated, setIsAuthenticated] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [wrongRoleRedirect, setWrongRoleRedirect] = useState(null);

  useEffect(() => {
    const checkAuth = async () => {
      let tokenKey = 'accessToken';
      let refreshTokenKey = 'refreshToken';
      let dataKey = 'userData';

      switch (userType) {
        case 'vendor':
          tokenKey = 'vendorAccessToken';
          refreshTokenKey = 'vendorRefreshToken';
          dataKey = 'vendorData';
          break;
        case 'worker':
          tokenKey = 'workerAccessToken';
          refreshTokenKey = 'workerRefreshToken';
          dataKey = 'workerData';
          break;
        case 'engineer':
          tokenKey = 'engineerAccessToken';
          refreshTokenKey = 'engineerRefreshToken';
          dataKey = 'engineerData';
          break;
        case 'admin':
          tokenKey = 'adminAccessToken';
          refreshTokenKey = 'adminRefreshToken';
          dataKey = 'adminData';
          break;
        case 'b2b':
          tokenKey = 'b2bAccessToken';
          refreshTokenKey = 'b2bRefreshToken';
          dataKey = 'b2bData';
          break;
        case 'user':
        default:
          tokenKey = 'accessToken';
          refreshTokenKey = 'refreshToken';
          dataKey = 'userData';
          break;
      }

      const token = sessionStorage.getItem(tokenKey) || localStorage.getItem(tokenKey);
      const refreshToken = sessionStorage.getItem(refreshTokenKey) || localStorage.getItem(refreshTokenKey);
      const userData = sessionStorage.getItem(dataKey) || localStorage.getItem(dataKey);

      if (token && userData) {
        try {
          const parts = token.split('.');
          if (parts.length === 3) {
            const payload = JSON.parse(atob(parts[1]));
            const currentTime = Math.floor(Date.now() / 1000);

            let isValid = false;
            if (payload.exp && payload.exp > currentTime) {
              isValid = true;
            } else if (refreshToken) {
              console.log(`[Auth] Access token expired for ${userType}, but refresh token exists. Proveding...`);
              isValid = true;
            }

            if (isValid) {
              // Enforce role match when claim/payload is present
              const payloadRole = String(payload.role || payload.userType || '').toLowerCase();
              let storedRole = '';
              try {
                const parsed = JSON.parse(userData);
                storedRole = String(parsed.role || parsed.userType || '').toLowerCase();
              } catch {
                storedRole = '';
              }
              const expected = String(userType).toLowerCase();
              const effectiveRole = payloadRole || storedRole;
              if (effectiveRole && effectiveRole !== expected && !(expected === 'b2b' && effectiveRole === 'b2b_client')) {
                const roleHomes = {
                  user: '/user/dashboard',
                  vendor: '/vendor/dashboard',
                  worker: '/worker/dashboard',
                  engineer: '/engineer/dashboard',
                  admin: '/admin/dashboard',
                  b2b: '/b2b/dashboard',
                };
                setWrongRoleRedirect(roleHomes[effectiveRole] || (redirectTo || `/${expected}/login`));
                setIsAuthenticated(false);
                setIsLoading(false);
                return;
              }

              setIsAuthenticated(true);
              setIsLoading(false);
              
              // Only initialize push notifications when user is truly authenticated
              import('../../services/pushNotificationService').then((module) => {
                module.initializePushNotifications(userType);
              }).catch(() => {});
              
            } else {
              // Truly expired and no way to refresh
              handleExpiredSession(tokenKey, refreshTokenKey, dataKey);
            }
          } else {
            setIsAuthenticated(false);
            setIsLoading(false);
          }
        } catch (error) {
          console.error('Token validation error:', error);
          setIsAuthenticated(false);
          setIsLoading(false);
        }
      } else {
        setIsAuthenticated(false);
        setIsLoading(false);
      }
    };

    const handleExpiredSession = (tokenKey, refreshTokenKey, dataKey) => {
      console.log('Session truly expired, clearing auth data');
      localStorage.removeItem(tokenKey);
      localStorage.removeItem(refreshTokenKey);
      localStorage.removeItem(dataKey);
      sessionStorage.removeItem(tokenKey);
      sessionStorage.removeItem(refreshTokenKey);
      sessionStorage.removeItem(dataKey);
      setIsAuthenticated(false);
      setIsLoading(false);
    };

    checkAuth();
  }, [userType, location.pathname]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-white">
        <div className="flex flex-col items-center gap-3">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2" style={{ borderColor: '#00a6a6' }}></div>
          <p className="text-gray-600 text-sm">Checking authentication...</p>
        </div>
      </div>
    );
  }

  if (wrongRoleRedirect) {
    return <Navigate to={wrongRoleRedirect} replace />;
  }

  if (isAuthenticated === false) {
    // Determine redirect path
    const defaultRedirects = {
      user: '/user/login',
      vendor: '/vendor/login',
      worker: '/worker/login',
      engineer: '/engineer/login',
      admin: '/admin/login',
      b2b: '/b2b/login'
    };

    const redirectPath = redirectTo || defaultRedirects[userType] || '/user/login';

    // Toast removed from render phase to prevent "Cannot update a component while rendering" error
    // If you need a toast, trigger it in useEffect before setting isAuthenticated(false) or rely on LoginPage to show "Please login"

    if (userType === 'user') rememberReturnTo(location);
    return <Navigate to={redirectPath} state={{ from: location }} replace />;
  }

  // Arrived at the page that was waiting for sign in
  if (userType === 'user' && isAuthenticated) forgetReturnTo(location);

  return children;
};

export default ProtectedRoute;

