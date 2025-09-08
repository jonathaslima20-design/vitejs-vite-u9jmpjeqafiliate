import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { loadTrackingSettings, injectMetaPixel, injectGoogleAnalytics } from '@/lib/tracking';
import { logCategoryOperation, sanitizeCategoryName } from '@/lib/categoryUtils';
import { updateMetaTags, updateFavicon, getCorretorMetaTags, resetMetaTags } from '@/utils/metaTags';
import { validateSession } from '@/lib/auth/simpleAuth';
import type { User } from '@/types';

interface UseCorretorDataProps {
  slug: string | undefined;
}

interface UseCorretorDataReturn {
  corretor: User | null;
  loading: boolean;
  error: string | null;
}

/**
 * Custom hook for loading corretor data and applying theme/tracking
 */
export function useCorretorData({ slug }: UseCorretorDataProps): UseCorretorDataReturn {
  const [corretor, setCorretor] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Validate session on component mount
    validateSession();
    
    if (slug) {
      fetchCorretorData();
    }

    return () => {
      try {
        // Reset meta tags to default when leaving the storefront
        resetMetaTags();
        // Clean up theme classes when leaving the storefront
        document.documentElement.classList.remove('light', 'dark');
      } catch (e) {
        console.error('Error cleaning up styles:', e);
      }
    };
  }, [slug]);

  const fetchCorretorData = async () => {
    try {
      setLoading(true);
      setError(null);
      
      if (!slug) {
        setError('Usuário não encontrado');
        return;
      }
      
      logCategoryOperation('LOADING_CORRETOR_DATA', { slug });
      
      const { data: corretorData, error: corretorError } = await supabase
        .from('users')
        .select(`
          id,
          name,
          email,
          role,
          phone,
          avatar_url,
          cover_url_desktop,
          cover_url_mobile,
          promotional_banner_url_desktop,
          promotional_banner_url_mobile,
          slug,
          is_blocked,
          bio,
          whatsapp,
          instagram,
          location_url,
          theme,
          currency,
          language
        `)
        .eq('slug', slug)
        .eq('role', 'corretor')
        .eq('is_blocked', false)
        .maybeSingle();
        
      if (corretorError || !corretorData) {
        logCategoryOperation('CORRETOR_NOT_FOUND', { slug, error: corretorError });
        setError(`Usuário não encontrado: ${slug}`);
        return;
      }
      
      logCategoryOperation('CORRETOR_LOADED', { 
        name: corretorData.name, 
        id: corretorData.id,
        slug: corretorData.slug,
        theme: corretorData.theme,
        currency: corretorData.currency,
        language: corretorData.language
      });
      
      setCorretor(corretorData);
      
      // Define current language with fallback
      const currentLanguage = corretorData.language || 'pt-BR';
      
      // CRITICAL: Force immediate meta tag update
      console.log('🏷️ FORCING META TAG UPDATE FOR CORRETOR:', {
        name: corretorData.name,
        slug: corretorData.slug,
        avatar: corretorData.avatar_url,
        language: currentLanguage
      });
      
      // Update meta tags for social media previews with correct title
      const metaConfig = getCorretorMetaTags(corretorData, currentLanguage);
      
      console.log('🏷️ APPLYING CORRETOR META TAGS:', {
        name: corretorData.name,
        slug: corretorData.slug,
        avatar: corretorData.avatar_url,
        language: currentLanguage,
        metaConfig
      });
      
      updateMetaTags(metaConfig);
      
      // Force additional updates for better compatibility
      setTimeout(() => {
        updateMetaTags(metaConfig);
        console.log('🏷️ SECOND META TAG UPDATE COMPLETED FOR CORRETOR');
      }, 100);
      
      // Third update with longer delay for stubborn caches
      setTimeout(() => {
        updateMetaTags(metaConfig);
        console.log('🏷️ THIRD META TAG UPDATE COMPLETED FOR CORRETOR');
        
        // Force document title update multiple times
        document.title = metaConfig.title;
        setTimeout(() => {
          document.title = metaConfig.title;
          console.log('🏷️ FINAL TITLE UPDATE:', metaConfig.title);
        }, 100);
      }, 500);
      
      // Update favicon to user's avatar if available
      if (corretorData.avatar_url) {
        updateFavicon(corretorData.avatar_url);
        console.log('🖼️ FAVICON UPDATED TO USER AVATAR:', corretorData.avatar_url);
      } else {
        console.log('⚠️ NO USER AVATAR FOUND, USING DEFAULT FAVICON');
      }
      
      // Force multiple title updates to ensure it sticks
      document.title = metaConfig.title;
      setTimeout(() => {
        document.title = metaConfig.title;
      }, 50);

      // Apply corretor's theme to the storefront
      if (corretorData.theme) {
        console.log('Applying theme:', corretorData.theme);
        document.documentElement.classList.remove('light', 'dark');
        document.documentElement.classList.add(corretorData.theme);
      }

      // Load tracking settings
      try {
        const trackingSettings = await loadTrackingSettings(corretorData.id);
        
        if (trackingSettings?.meta_pixel_id) {
          injectMetaPixel(trackingSettings.meta_pixel_id);
        }
        
        if (trackingSettings?.ga_measurement_id) {
          injectGoogleAnalytics(trackingSettings.ga_measurement_id);
        }
      } catch (trackingError) {
        console.warn('Error loading tracking settings:', trackingError);
        // Don't fail the entire page load for tracking errors
      }

      console.log('🌍 CORRETOR LOCALE SETTINGS:', {
        name: corretorData.name,
        currency: corretorData.currency,
        language: corretorData.language,
        theme: corretorData.theme
      });
      
    } catch (err: any) {
      logCategoryOperation('FETCH_CORRETOR_ERROR', err);
      console.error('Error fetching corretor data:', err);
      setError(`Error loading seller data: ${err.message || 'Unknown error'}`);
    } finally {
      setLoading(false);
    }
  };

  return {
    corretor,
    loading,
    error
  };
}