import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { supabase } from './supabase';
import { sanitizeCategoryName, categoriesEqual, logCategoryOperation, normalizeCategoryNameForComparison } from './categoryUtils';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Get initials from a name
export function getInitials(name: string): string {
  if (!name) return '';
  
  const names = name.split(' ');
  if (names.length === 1) return names[0][0].toUpperCase();
  
  return (names[0][0] + names[names.length - 1][0]).toUpperCase();
}

// Format currency value
export function formatCurrency(value: number, currency: string = 'BRL', locale: string = 'pt-BR'): string {
  console.log('💰 FORMAT CURRENCY CALLED:', {
    value,
    currency,
    locale,
    valueType: typeof value,
    isNaN: isNaN(value)
  });
  
  // Validate inputs
  if (typeof value !== 'number' || isNaN(value)) {
    console.warn('Invalid currency value:', value);
    // Return formatted zero based on currency
    try {
      return new Intl.NumberFormat(locale || 'pt-BR', {
        style: 'currency',
        currency: currency || 'BRL',
      }).format(0);
    } catch {
      return 'R$ 0,00'; // Ultimate fallback
    }
  }
  
  // Ensure we have valid currency and locale
  const validCurrency = currency || 'BRL';
  const validLocale = locale || 'pt-BR';
  
  console.log('💰 FORMATTING CURRENCY:', { 
    value, 
    currency: validCurrency, 
    locale: validLocale,
    inputCurrency: currency,
    inputLocale: locale
  });
  
  try {
    const formatted = new Intl.NumberFormat(validLocale, {
      style: 'currency',
      currency: validCurrency,
    }).format(value);
    
    console.log('💰 CURRENCY FORMATTED SUCCESSFULLY:', {
      input: value,
      output: formatted,
      currency: validCurrency,
      locale: validLocale
    });
    return formatted;
  } catch (error) {
    console.error('💰 ERROR FORMATTING CURRENCY:', error, { 
      value, 
      currency: validCurrency, 
      locale: validLocale 
    });
    // Fallback to BRL formatting
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(value);
  }
}

// Format phone number for display
export function formatPhone(phone: string): string {
  if (!phone) return '';
  
  // Remove non-numeric characters
  const numbers = phone.replace(/\D/g, '');
  
  // Format: (XX) XXXXX-XXXX
  if (numbers.length === 11) {
    return `(${numbers.slice(0, 2)}) ${numbers.slice(2, 7)}-${numbers.slice(7)}`;
  }
  
  return phone;
}

// Clean and validate WhatsApp number - COMPLETELY REWRITTEN
export function cleanWhatsAppNumber(phone: string): string {
  if (!phone) return '';
  
  // Remove all non-numeric characters
  let numbers = phone.replace(/\D/g, '');
  
  if (numbers.length === 0) return '';
  
  // Handle different Brazilian number formats
  if (numbers.length === 10) {
    // Keep 10-digit numbers as is (landline format: XX XXXX-XXXX)
    // Don't add 9 automatically - let user decide
    return numbers;
  } else if (numbers.length === 11) {
    // Current format: XX 9XXXX-XXXX -> keep as is
    // Keep 11-digit numbers as is (mobile format: XX 9XXXX-XXXX)
    return numbers;
  } else if (numbers.length === 13 && numbers.startsWith('55')) {
    // Number with country code: 55 XX 9XXXX-XXXX
    numbers = numbers.slice(2); // Remove country code for storage
    return numbers;
  } else if (numbers.length === 12 && numbers.startsWith('55')) {
    // Format with country code: 55 XX XXXX-XXXX (landline) or 55 XX 9XXXX-XXXX (mobile)
    const withoutCountry = numbers.slice(2);
    return withoutCountry;
  }
  
  // Final validation - should be 10 or 11 digits
  if (numbers.length !== 10 && numbers.length !== 11) {
    console.warn('Invalid WhatsApp number length:', numbers.length, 'for number:', numbers);
    return numbers; // Return as is, let user fix it
  }
  
  return numbers;
}

// Generate WhatsApp URL - COMPLETELY REWRITTEN
export function generateWhatsAppUrl(phone: string, message: string = ''): string {
  if (!phone) {
    console.warn('No phone number provided for WhatsApp URL');
    return '#';
  }
  
  // Clean the number
  const cleanNumber = cleanWhatsAppNumber(phone);
  
  if (!cleanNumber) {
    console.warn('Could not clean phone number:', phone);
    return '#';
  }
  
  // Always add Brazil country code (55) for WhatsApp
  const whatsappNumber = '55' + cleanNumber;
  
  console.log('WhatsApp URL generation:', {
    original: phone,
    cleaned: cleanNumber,
    final: whatsappNumber
  });
  
  // Encode message
  const encodedMessage = message ? encodeURIComponent(message) : '';
  
  // Generate URL
  const url = `https://wa.me/${whatsappNumber}${encodedMessage ? `?text=${encodedMessage}` : ''}`;
  
  console.log('Generated WhatsApp URL:', url);
  return url;
}

// Format WhatsApp number for display
export function formatWhatsAppForDisplay(phone: string): string {
  if (!phone) return '';
  
  const cleaned = cleanWhatsAppNumber(phone);
  if (cleaned.length === 11) {
    return `(${cleaned.slice(0, 2)}) ${cleaned.slice(2, 7)}-${cleaned.slice(7)}`;
  } else if (cleaned.length === 10) {
    return `(${cleaned.slice(0, 2)}) ${cleaned.slice(2, 6)}-${cleaned.slice(6)}`;
  }
  
  return phone;
}

// Generate URL-friendly slug
export function generateSlug(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

// Sync user categories with storefront settings - IMPROVED VERSION
export async function syncUserCategoriesWithStorefrontSettings(userId: string): Promise<void> {
  if (!userId) {
    logCategoryOperation('SYNC_ERROR', 'userId is required');
    return;
  }

  try {
    logCategoryOperation('SYNC_START', { userId });

    // 1. Get all unique categories from user's visible products
    const { data: products, error: productsError } = await supabase
      .from('products')
      .select('category')
      .eq('user_id', userId)
      .eq('is_visible_on_storefront', true);

    if (productsError) {
      logCategoryOperation('SYNC_ERROR', { step: 'fetch_products', error: productsError });
      throw productsError;
    }

    // Extract unique categories with proper sanitization
    const categoriesMap = new Map<string, string>(); // normalized -> original
    products?.forEach(product => {
      if (product.category && Array.isArray(product.category)) {
        product.category.forEach(cat => {
          const sanitized = sanitizeCategoryName(cat);
          if (sanitized) {
            const normalized = normalizeCategoryNameForComparison(sanitized);
            // Keep the first occurrence of each normalized category (preserves original formatting)
            if (!categoriesMap.has(normalized)) {
              categoriesMap.set(normalized, sanitized);
            }
          }
        });
      }
    });

    const categoriesList = Array.from(categoriesMap.values()).sort();
    logCategoryOperation('CATEGORIES_EXTRACTED', { count: categoriesList.length, categories: categoriesList });

    if (categoriesList.length === 0) {
      logCategoryOperation('NO_CATEGORIES', 'clearing category settings');
      
      // Clear category settings if no categories exist
      const { data: currentSettings } = await supabase
        .from('user_storefront_settings')
        .select('settings')
        .eq('user_id', userId)
        .maybeSingle();

      if (currentSettings?.settings) {
        const updatedSettings = {
          ...currentSettings.settings,
          categoryDisplaySettings: [],
        };

        await supabase
          .from('user_storefront_settings')
          .upsert({
            user_id: userId,
            settings: updatedSettings
          }, {
            onConflict: 'user_id'
          });
      }
      
      return;
    }

    // 2. Get current storefront settings with retry logic
    let settings, settingsError;
    let retryCount = 0;
    const maxRetries = 3;
    
    while (retryCount < maxRetries) {
      const result = await supabase
        .from('user_storefront_settings')
        .select('settings')
        .eq('user_id', userId)
        .maybeSingle();
      
      settings = result.data;
      settingsError = result.error;
      
      if (!settingsError) break;
      
      retryCount++;
      logCategoryOperation('RETRY_SETTINGS', { attempt: retryCount, maxRetries });
      await new Promise(resolve => setTimeout(resolve, 500 * retryCount));
    }

    if (settingsError && settingsError.code !== 'PGRST116') {
      logCategoryOperation('SETTINGS_ERROR', { error: settingsError, retries: retryCount });
      throw settingsError;
    }

    // 3. Get current category display settings or create empty array
    const currentSettings = settings?.settings || {};
    const currentCategorySettings = currentSettings.categoryDisplaySettings || [];

    logCategoryOperation('CURRENT_SETTINGS', { count: currentCategorySettings.length, settings: currentCategorySettings });

    // 4. Create a map of existing categories for quick lookup
    const existingCategoriesMap = new Map();
    currentCategorySettings.forEach((setting: any) => {
      if (setting.category) {
        const sanitized = sanitizeCategoryName(setting.category);
        const normalized = normalizeCategoryNameForComparison(sanitized);
        existingCategoriesMap.set(normalized, { ...setting, category: sanitized });
      }
    });

    // 5. Build the updated category settings
    const updatedCategorySettings: any[] = [];

    // First, add existing categories in their current order (if they still exist in products) with normalized comparison
    currentCategorySettings.forEach((setting: any) => {
      if (setting.category) {
        const sanitizedSetting = sanitizeCategoryName(setting.category);
        const foundCategory = categoriesList.find(cat => categoriesEqual(cat, sanitizedSetting));
        
        if (foundCategory) {
          updatedCategorySettings.push({
            ...setting,
            category: foundCategory, // Use the original formatted version from products
            order: updatedCategorySettings.length
          });
        }
      }
    });

    // Then, add new categories that don't exist in settings yet (with normalized comparison)
    categoriesList.forEach((category) => {
      const existsInSettings = updatedCategorySettings.some(setting => 
        categoriesEqual(setting.category, category)
      );
      
      if (!existsInSettings) {
        updatedCategorySettings.push({
          category,
          order: updatedCategorySettings.length, // Ensure sequential order
          enabled: true // NEW CATEGORIES ARE ENABLED BY DEFAULT
        });
      }
    });

    // Ensure proper order values (0, 1, 2, 3...)
    updatedCategorySettings.forEach((setting, index) => {
      setting.order = index;
    });

    logCategoryOperation('UPDATED_SETTINGS', { 
      count: updatedCategorySettings.length, 
      settings: updatedCategorySettings.map(s => ({ category: s.category, order: s.order, enabled: s.enabled }))
    });

    // 6. Update the storefront settings
    const updatedSettings = {
      ...currentSettings,
      categoryDisplaySettings: updatedCategorySettings,
      // Preserve other settings
      filters: currentSettings.filters || {
        showFilters: true,
        showSearch: true,
        showPriceRange: true,
        showCategories: true,
        showBrands: true,
        showGender: true,
        showStatus: true,
        showCondition: true,
      },
      priceRange: currentSettings.priceRange || {
        minPrice: 10,
        maxPrice: 5000,
      },
      itemsPerPage: currentSettings.itemsPerPage || 12,
    };

    // 7. Upsert the settings with immediate effect
    let upsertError;
    retryCount = 0;
    
    while (retryCount < maxRetries) {
      const result = await supabase
        .from('user_storefront_settings')
        .upsert({
          user_id: userId,
          settings: updatedSettings
        }, {
          onConflict: 'user_id'
        });
      
      upsertError = result.error;
      
      if (!upsertError) break;
      
      retryCount++;
      logCategoryOperation('RETRY_UPSERT', { attempt: retryCount, maxRetries });
      await new Promise(resolve => setTimeout(resolve, 500 * retryCount));
    }

    if (upsertError) {
      logCategoryOperation('UPSERT_ERROR', { error: upsertError, retries: retryCount });
      throw upsertError;
    }

    // 8. CRITICAL: Force a small delay and verify the update was successful
    await new Promise(resolve => setTimeout(resolve, 500));
    
    // Verify the settings were actually saved
    const { data: verifySettings, error: verifyError } = await supabase
      .from('user_storefront_settings')
      .select('settings')
      .eq('user_id', userId)
      .single();
    
    if (verifyError) {
      logCategoryOperation('VERIFY_ERROR', verifyError);
    } else {
      logCategoryOperation('SYNC_SUCCESS', { 
        verified: true, 
        finalCount: verifySettings?.settings?.categoryDisplaySettings?.length || 0 
      });
    }

  } catch (error) {
    logCategoryOperation('SYNC_FATAL_ERROR', error);
    // Don't throw the error to avoid breaking the product creation/update flow
    // Just log it for debugging
  }
}

// Force refresh category sync - NEW FUNCTION
export async function forceRefreshCategorySync(userId: string): Promise<boolean> {
  try {
    console.log('Force refreshing category sync for user:', userId);
    await syncUserCategoriesWithStorefrontSettings(userId);
    return true;
  } catch (error) {
    console.error('Error in forceRefreshCategorySync:', error);
    return false;
  }
}

// Get color value for circle display
export function getColorValue(colorName: string): string {
  const colorMap: Record<string, string> = {
    'preto': '#000000',
    'branco': '#FFFFFF',
    'cinza': '#808080',
    'azul': '#0066CC',
    'vermelho': '#CC0000',
    'verde': '#00CC00',
    'amarelo': '#FFCC00',
    'rosa': '#FF69B4',
    'roxo': '#8A2BE2',
    'laranja': '#FF8C00',
    'marrom': '#8B4513',
    'bege': '#F5F5DC',
    'dourado': '#FFD700',
    'prateado': '#C0C0C0',
    'navy': '#000080',
    'vinho': '#722F37',
    'nude': '#E3C4A8',
    'off-white': '#FAF0E6',
    'creme': '#FFFDD0',
    'caramelo': '#D2691E'
  };
  
  const normalizedColor = colorName.toLowerCase().trim();
  return colorMap[normalizedColor] || '#6B7280';
}