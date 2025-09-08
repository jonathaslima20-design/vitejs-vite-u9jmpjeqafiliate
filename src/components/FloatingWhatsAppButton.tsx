import { MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { generateWhatsAppUrl } from '@/lib/utils';
import { motion } from 'framer-motion';
import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';

interface FloatingWhatsAppButtonProps {
  className?: string;
}

export default function FloatingWhatsAppButton({ className }: FloatingWhatsAppButtonProps) {
  const [isVisible, setIsVisible] = useState(false);
  const location = useLocation();
  
  // Show button after a small delay for better UX
  useEffect(() => {
    const timer = setTimeout(() => setIsVisible(true), 1000);
    return () => clearTimeout(timer);
  }, []);

  // Hide button on login and register pages
  const hiddenPaths = ['/login', '/register'];
  
  // Check if current path is a corretor page (/{slug} or /{slug}/produtos/{id})
  const isCorretorPage = location.pathname.match(/^\/[^\/]+$/) || 
                         location.pathname.match(/^\/[^\/]+\/produtos\/[^\/]+$/);
  
  const shouldHide = hiddenPaths.includes(location.pathname) || isCorretorPage;

  if (!isVisible || shouldHide) return null;

  const whatsappNumber = '5591981969247'; // Número com código do país
  const defaultMessage = 'Olá! Gostaria de saber mais sobre o VitrineTurbo.';
  const whatsappUrl = generateWhatsAppUrl(whatsappNumber, defaultMessage);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.8, y: 20 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ 
        duration: 0.5,
        type: "spring",
        stiffness: 300,
        damping: 25
      }}
      className={`fixed bottom-6 right-6 z-50 ${className}`}
    >
      <Button
        size="sm"
        className="h-12 w-12 rounded-full shadow-lg hover:shadow-xl transition-all duration-300 border-0 group"
        asChild
      >
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Falar no WhatsApp"
        >
          <motion.div
            animate={{ 
              scale: [1, 1.1, 1],
              rotate: [0, 5, -5, 0]
            }}
            transition={{ 
              duration: 2,
              repeat: Infinity,
              repeatType: "reverse",
              ease: "easeInOut"
            }}
          >
            <MessageCircle className="h-5 w-5 group-hover:scale-110 transition-transform duration-300" />
          </motion.div>
        </a>
      </Button>

      {/* Pulse animation ring */}
      <motion.div
        animate={{ 
          scale: [1, 1.4, 1],
          opacity: [0.7, 0, 0.7]
        }}
        transition={{ 
          duration: 2,
          repeat: Infinity,
          ease: "easeInOut"
        }}
        className="absolute inset-0 rounded-full bg-primary -z-10"
      />
    </motion.div>
  );
}