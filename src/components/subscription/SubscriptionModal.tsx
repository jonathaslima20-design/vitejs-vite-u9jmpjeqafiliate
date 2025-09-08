import { useState, useEffect } from 'react';
import { Check, ExternalLink, Crown, Zap, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { supabase } from '@/lib/supabase';
import { formatCurrency } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import type { SubscriptionPlan } from '@/types';

interface SubscriptionModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function SubscriptionModal({ open, onOpenChange }: SubscriptionModalProps) {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();

  useEffect(() => {
    if (open) {
      fetchPlans();
    }
  }, [open]);

  const fetchPlans = async () => {
    try {
      const { data, error } = await supabase
        .from('subscription_plans')
        .select('*')
        .eq('is_active', true)
        .order('display_order', { ascending: true });

      if (error) throw error;
      setPlans(data || []);
    } catch (error) {
      console.error('Error fetching plans:', error);
    } finally {
      setLoading(false);
    }
  };

  const getPlanIcon = (duration: string) => {
    switch (duration) {
      case 'Trimestral':
        return <Zap className="h-6 w-6 text-blue-500" />;
      case 'Semestral':
        return <Star className="h-6 w-6 text-purple-500" />;
      case 'Anual':
        return <Crown className="h-6 w-6 text-yellow-500" />;
      default:
        return <Check className="h-6 w-6 text-green-500" />;
    }
  };

  const getPlanColor = (duration: string) => {
    switch (duration) {
      case 'Trimestral':
        return 'border-blue-200 hover:border-blue-300 bg-blue-50/50';
      case 'Semestral':
        return 'border-purple-200 hover:border-purple-300 bg-purple-50/50';
      case 'Anual':
        return 'border-yellow-200 hover:border-yellow-300 bg-yellow-50/50';
      default:
        return 'border-gray-200 hover:border-gray-300';
    }
  };

  const getPopularBadge = (duration: string) => {
    if (duration === 'Anual') {
      return (
        <div className="absolute -top-3 left-1/2 -translate-x-1/2">
          <Badge className="bg-gradient-to-r from-yellow-500 to-orange-500 text-white px-3 py-1">
            Mais Popular
          </Badge>
        </div>
      );
    }
    return null;
  };

  const features = [
    'Catálogo Digital via Link',
    'Painel Administrativo',
    'Cadastro ilimitado de produtos',
    'Funcionalidade de carrinho de compras',
    'Configuração de links externos',
    'Integração com Meta Pixel e Google Tag',
    'Programa de Indicação ("Indique e Ganhe")',
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-2xl font-bold text-center">
            Escolha seu Plano
          </DialogTitle>
          <DialogDescription className="text-center">
            Ative sua conta e tenha acesso completo à plataforma VitrineTurbo
          </DialogDescription>
        </DialogHeader>

        {user?.plan_status === 'active' && (
          <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-6">
            <div className="flex items-center gap-2">
              <Check className="h-5 w-5 text-green-600" />
              <span className="text-green-800 font-medium">
                Seu plano está ativo! Você já tem acesso completo à plataforma.
              </span>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6">
          {loading ? (
            <div className="col-span-3 flex items-center justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
          ) : plans.length === 0 ? (
            <div className="col-span-3 text-center py-8">
              <p className="text-muted-foreground">Nenhum plano disponível no momento</p>
            </div>
          ) : (
          <>
            {plans.map((plan) => (
            <Card 
              key={plan.id} 
              className={`relative transition-all duration-300 hover:shadow-lg ${getPlanColor(plan.duration)}`}
            >
              {getPopularBadge(plan.duration)}
              
              <CardHeader className="text-center pb-4">
                <div className="flex justify-center mb-3">
                  {getPlanIcon(plan.duration)}
                </div>
                <CardTitle className="text-xl">{plan.name}</CardTitle>
                <div className="text-3xl font-bold text-primary">
                  {formatCurrency(plan.price, user?.currency || 'BRL', user?.language || 'pt-BR')}
                </div>
                <p className="text-sm text-muted-foreground">
                  Pagamento único por {plan.duration.toLowerCase()}
                </p>
              </CardHeader>
              
              <CardContent className="space-y-4">
                <div className="space-y-3">
                  <h4 className="font-semibold text-sm">Recursos incluídos:</h4>
                  <ul className="space-y-2">
                    {features.map((feature, index) => (
                      <li key={index} className="flex items-start gap-2 text-sm">
                        <Check className="h-4 w-4 text-green-500 mt-0.5 flex-shrink-0" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-4">
                  {plan.checkout_url ? (
                    <Button 
                      className="w-full" 
                      size="lg"
                      asChild
                    >
                      <a 
                        href={plan.checkout_url} 
                        target="_blank" 
                        rel="noopener noreferrer"
                      >
                        <ExternalLink className="h-4 w-4 mr-2" />
                        Assinar Agora
                      </a>
                    </Button>
                  ) : (
                    <Button 
                      className="w-full" 
                      size="lg"
                      variant="outline"
                      disabled
                    >
                      Em Breve
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
            ))}
          </>
          )}
        </div>

        <div className="mt-8 p-6 bg-muted/50 rounded-lg">
          <h3 className="font-semibold mb-3">Por que escolher o VitrineTurbo?</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div className="space-y-2">
              <p className="flex items-center gap-2">
                <Check className="h-4 w-4 text-green-500" />
                Interface moderna e responsiva
              </p>
              <p className="flex items-center gap-2">
                <Check className="h-4 w-4 text-green-500" />
                Suporte técnico especializado
              </p>
              <p className="flex items-center gap-2">
                <Check className="h-4 w-4 text-green-500" />
                Atualizações constantes
              </p>
            </div>
            <div className="space-y-2">
              <p className="flex items-center gap-2">
                <Check className="h-4 w-4 text-green-500" />
                Segurança e confiabilidade
              </p>
              <p className="flex items-center gap-2">
                <Check className="h-4 w-4 text-green-500" />
                Analytics e relatórios detalhados
              </p>
              <p className="flex items-center gap-2">
                <Check className="h-4 w-4 text-green-500" />
                Ganhe dinheiro indicando amigos
              </p>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}