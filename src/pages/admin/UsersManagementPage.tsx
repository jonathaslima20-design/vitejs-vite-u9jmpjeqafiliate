import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import * as z from 'zod';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Search, Loader2, Shield, Ban, CheckCircle, Plus, Users, ArrowUpDown, Key, Eye, EyeOff, Lock, CheckSquare, Square } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { toast } from 'sonner';
import { changeUserPassword } from '@/lib/adminApi';
import { Checkbox } from '@/components/ui/checkbox';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from "@/components/ui/form";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useAuth } from '@/contexts/AuthContext';
import { Badge } from '@/components/ui/badge';
import PlanStatusBadge from '@/components/subscription/PlanStatusBadge';
import { UserBulkActionsPanel } from '@/components/admin/UserBulkActionsPanel';
import type { SubscriptionPlan } from '@/types';

interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  created_at: string;
  is_blocked?: boolean;
  plan_status?: string;
  created_by?: string;
  creator?: {
    name: string;
    email: string;
  };
}

interface SortConfig {
  column: string;
  direction: 'asc' | 'desc';
}

const ITEMS_PER_PAGE = 10;

const passwordChangeFormSchema = z.object({
  password: z.string()
    .min(6, 'A senha deve ter pelo menos 6 caracteres')
    .max(72, 'A senha deve ter no máximo 72 caracteres'),
  confirmPassword: z.string()
}).refine((data) => data.password === data.confirmPassword, {
  message: "As senhas não coincidem",
  path: ["confirmPassword"],
});

export default function UsersManagementPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [deleteLoading, setDeleteLoading] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalUsers, setTotalUsers] = useState(0);
  const [sort, setSort] = useState<SortConfig>({ column: 'created_at', direction: 'desc' });
  const [changePasswordUserId, setChangePasswordUserId] = useState<string | null>(null);
  const [changingPassword, setChangingPassword] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [activeTab, setActiveTab] = useState('all');
  const [selectedUserIds, setSelectedUserIds] = useState<Set<string>>(new Set());
  const [isBulkActionActive, setIsBulkActionActive] = useState(false);
  const [bulkActionLoading, setBulkActionLoading] = useState(false);
  const [subscriptionPlans, setSubscriptionPlans] = useState<SubscriptionPlan[]>([]);
  const { user: currentUser } = useAuth();

  const changePasswordForm = useForm<z.infer<typeof passwordChangeFormSchema>>({
    resolver: zodResolver(passwordChangeFormSchema),
    defaultValues: {
      password: '',
      confirmPassword: '',
    },
  });

  useEffect(() => {
    fetchUsers();
    fetchSubscriptionPlans();
  }, [currentUser?.id, currentPage, sort, activeTab, searchQuery]);

  const fetchSubscriptionPlans = async () => {
    try {
      const { data, error } = await supabase
        .from('subscription_plans')
        .select('*')
        .eq('is_active', true)
        .order('display_order', { ascending: true });

      if (error) throw error;
      setSubscriptionPlans(data || []);
    } catch (error) {
      console.error('Error fetching subscription plans:', error);
    }
  };
  const fetchUsers = async () => {
    try {
      setLoading(true);

      let query = supabase
        .from('users')
        .select(`
          *,
          creator:created_by (
            name,
            email
          )
        `, { count: 'exact' });

      // Apply role-based filtering
      if (currentUser?.role === 'parceiro') {
        query = query.eq('created_by', currentUser.id);
      } else if (currentUser?.role === 'admin') {
        // For admins, filter by role
        if (activeTab !== 'all') {
          query = query.eq('role', activeTab);
        }
      }

      // Apply search filter if searchQuery exists
      if (searchQuery.trim()) {
        query = query.or(
          `name.ilike.%${searchQuery}%,email.ilike.%${searchQuery}%`
        );
      }

      // Apply sorting
      query = query.order(sort.column, { ascending: sort.direction === 'asc' });

      // Apply pagination
      const from = (currentPage - 1) * ITEMS_PER_PAGE;
      const to = from + ITEMS_PER_PAGE - 1;
      query = query.range(from, to);

      const { data, error, count } = await query;

      if (error) throw error;
      setUsers(data || []);
      setTotalUsers(count || 0);
    } catch (error) {
      console.error('Error fetching users:', error);
      toast.error('Erro ao carregar usuários');
    } finally {
      setLoading(false);
    }
  };

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    setCurrentPage(1); // Reset to first page when searching
    setSelectedUserIds(new Set()); // Clear selections when searching
  };

  const handleSort = (column: string) => {
    setSort(prev => ({
      column,
      direction: prev.column === column && prev.direction === 'asc' ? 'desc' : 'asc'
    }));
    setSelectedUserIds(new Set()); // Clear selections when sorting
  };

  const handleSelectUser = (userId: string, checked: boolean) => {
    setSelectedUserIds(prev => {
      const newSet = new Set(prev);
      if (checked) {
        newSet.add(userId);
      } else {
        newSet.delete(userId);
      }
      return newSet;
    });
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedUserIds(new Set(users.map(user => user.id)));
    } else {
      setSelectedUserIds(new Set());
    }
  };

  const handleToggleBulkActions = () => {
    setIsBulkActionActive(!isBulkActionActive);
    setSelectedUserIds(new Set()); // Clear selections when toggling
  };

  const handleBulkActivatePlan = async (planId: string) => {
    try {
      setBulkActionLoading(true);
      const selectedIds = Array.from(selectedUserIds);
      
      // Find the selected plan
      const selectedPlan = subscriptionPlans.find(p => p.id === planId);
      if (!selectedPlan) {
        toast.error('Plano selecionado não encontrado');
        return;
      }

      // Calculate next payment date based on plan duration
      const startDate = new Date();
      const nextPaymentDate = new Date(startDate);
      
      switch (selectedPlan.duration) {
        case 'Trimestral':
          nextPaymentDate.setMonth(nextPaymentDate.getMonth() + 3);
          break;
        case 'Semestral':
          nextPaymentDate.setMonth(nextPaymentDate.getMonth() + 6);
          break;
        case 'Anual':
          nextPaymentDate.setFullYear(nextPaymentDate.getFullYear() + 1);
          break;
      }

      // Update users' plan status
      const { error: usersError } = await supabase
        .from('users')
        .update({ plan_status: 'active' })
        .in('id', selectedIds);

      if (usersError) throw usersError;

      // Create or update subscriptions for each user
      for (const userId of selectedIds) {
        // Check if subscription exists
        const { data: existingSubscription } = await supabase
          .from('subscriptions')
          .select('id')
          .eq('user_id', userId)
          .maybeSingle();

        const subscriptionData = {
          user_id: userId,
          plan_name: selectedPlan.name,
          monthly_price: selectedPlan.price,
          status: 'active',
          payment_status: 'paid',
          start_date: startDate.toISOString().split('T')[0],
          next_payment_date: nextPaymentDate.toISOString().split('T')[0],
        };

        if (existingSubscription) {
          // Update existing subscription
          await supabase
            .from('subscriptions')
            .update(subscriptionData)
            .eq('id', existingSubscription.id);
        } else {
          // Create new subscription
          await supabase
            .from('subscriptions')
            .insert(subscriptionData);
        }
      }

      // Update local state
      setUsers(prev => prev.map(user => 
        selectedIds.includes(user.id) 
          ? { ...user, plan_status: 'active' }
          : user
      ));

      setSelectedUserIds(new Set());
      toast.success(`Plano ativado para ${selectedIds.length} usuário${selectedIds.length > 1 ? 's' : ''}`);
    } catch (error) {
      console.error('Error activating plans:', error);
      toast.error('Erro ao ativar planos em lote');
    } finally {
      setBulkActionLoading(false);
    }
  };

  const handleBulkBlockUsers = async () => {
    try {
      setBulkActionLoading(true);
      const selectedIds = Array.from(selectedUserIds);
      const unblockedUsers = users.filter(user => selectedIds.includes(user.id) && !user.is_blocked);

      // Update users' blocked status
      const { error: usersError } = await supabase
        .from('users')
        .update({ is_blocked: true })
        .in('id', unblockedUsers.map(u => u.id));

      if (usersError) throw usersError;

      // Suspend subscriptions
      const { error: subscriptionsError } = await supabase
        .from('subscriptions')
        .update({ 
          status: 'suspended',
          payment_status: 'overdue'
        })
        .in('user_id', unblockedUsers.map(u => u.id));

      if (subscriptionsError) throw subscriptionsError;

      // Update local state
      setUsers(prev => prev.map(user => 
        unblockedUsers.some(u => u.id === user.id)
          ? { ...user, is_blocked: true }
          : user
      ));

      setSelectedUserIds(new Set());
      toast.success(`${unblockedUsers.length} usuário${unblockedUsers.length > 1 ? 's' : ''} bloqueado${unblockedUsers.length > 1 ? 's' : ''} com sucesso`);
    } catch (error) {
      console.error('Error blocking users:', error);
      toast.error('Erro ao bloquear usuários em lote');
    } finally {
      setBulkActionLoading(false);
    }
  };

  const handleBulkUnblockUsers = async () => {
    try {
      setBulkActionLoading(true);
      const selectedIds = Array.from(selectedUserIds);
      const blockedUsers = users.filter(user => selectedIds.includes(user.id) && user.is_blocked);

      // Update users' blocked status
      const { error: usersError } = await supabase
        .from('users')
        .update({ is_blocked: false })
        .in('id', blockedUsers.map(u => u.id));

      if (usersError) throw usersError;

      // Reactivate subscriptions
      const { error: subscriptionsError } = await supabase
        .from('subscriptions')
        .update({ 
          status: 'active',
          payment_status: 'paid'
        })
        .in('user_id', blockedUsers.map(u => u.id));

      if (subscriptionsError) throw subscriptionsError;

      // Update local state
      setUsers(prev => prev.map(user => 
        blockedUsers.some(u => u.id === user.id)
          ? { ...user, is_blocked: false }
          : user
      ));

      setSelectedUserIds(new Set());
      toast.success(`${blockedUsers.length} usuário${blockedUsers.length > 1 ? 's' : ''} desbloqueado${blockedUsers.length > 1 ? 's' : ''} com sucesso`);
    } catch (error) {
      console.error('Error unblocking users:', error);
      toast.error('Erro ao desbloquear usuários em lote');
    } finally {
      setBulkActionLoading(false);
    }
  };

  const handleBulkChangeRole = async (newRole: string) => {
    try {
      setBulkActionLoading(true);
      const selectedIds = Array.from(selectedUserIds);

      // Update users' role
      const { error } = await supabase
        .from('users')
        .update({ role: newRole })
        .in('id', selectedIds);

      if (error) throw error;

      // Update local state
      setUsers(prev => prev.map(user => 
        selectedIds.includes(user.id) 
          ? { ...user, role: newRole }
          : user
      ));

      setSelectedUserIds(new Set());
      toast.success(`Função alterada para ${selectedIds.length} usuário${selectedIds.length > 1 ? 's' : ''}`);
    } catch (error) {
      console.error('Error changing user roles:', error);
      toast.error('Erro ao alterar função dos usuários');
    } finally {
      setBulkActionLoading(false);
    }
  };
  const handleDeleteUser = async (userId: string) => {
    try {
      setDeleteLoading(userId);

      // Verificar se o usuário atual tem permissão
      if (!currentUser) {
        throw new Error('Usuário não autenticado');
      }

      // Buscar informações do usuário a ser deletado
      const { data: targetUser, error: targetError } = await supabase
        .from('users')
        .select('role, created_by')
        .eq('id', userId)
        .single();

      if (targetError) throw targetError;

      // Verificar permissões
      const canDelete = 
        // Admin pode deletar usuários não-admin
        (currentUser.role === 'admin' && targetUser.role !== 'admin') ||
        // Parceiros podem deletar usuários que criaram
        (currentUser.role === 'parceiro' && targetUser.created_by === currentUser.id);

      if (!canDelete) {
        throw new Error('Você não tem permissão para excluir este usuário');
      }

      // Marcar o usuário como bloqueado primeiro (soft delete)
      const { error: blockError } = await supabase
        .from('users')
        .update({ 
          is_blocked: true,
          email: `deleted_${Date.now()}_${targetUser.email || 'unknown'}` // Evitar conflitos de email
        })
        .eq('id', userId);

      if (blockError) throw blockError;

      // Deletar dados relacionados em ordem de dependência
      
      // 1. Buscar produtos do usuário
      const { data: products } = await supabase
        .from('products')
        .select('id')
        .eq('user_id', userId);

      if (products && products.length > 0) {
        const productIds = products.map(p => p.id);
        
        // Deletar imagens dos produtos
        await supabase
          .from('product_images')
          .delete()
          .in('product_id', productIds);

        // Deletar leads relacionados aos produtos
        await supabase
          .from('leads')
          .delete()
          .in('property_id', productIds);

        // Deletar visualizações relacionadas aos produtos
        await supabase
          .from('property_views')
          .delete()
          .in('property_id', productIds);

        // Deletar produtos
        await supabase
          .from('products')
          .delete()
          .eq('user_id', userId);
      }

      // 2. Deletar configurações do usuário
      await supabase
        .from('tracking_settings')
        .delete()
        .eq('user_id', userId);

      await supabase
        .from('user_storefront_settings')
        .delete()
        .eq('user_id', userId);

      await supabase
        .from('user_product_categories')
        .delete()
        .eq('user_id', userId);

      // 3. Finalmente, deletar o usuário
      const { error: deleteError } = await supabase
        .from('users')
        .delete()
        .eq('id', userId);

      if (deleteError) {
        // Se não conseguir deletar, pelo menos mantém bloqueado
        console.error('Erro ao deletar usuário, mantendo bloqueado:', deleteError);
        toast.warning('Usuário foi bloqueado mas não pôde ser completamente removido');
      } else {
        toast.success('Usuário excluído com sucesso');
      }

      // Atualizar estado local
      setUsers(users.filter(user => user.id !== userId));
    } catch (error: any) {
      console.error('Error deleting user:', error);
      toast.error(`Erro ao excluir usuário: ${error.message}`);
    } finally {
      setDeleteLoading(null);
    }
  };

  const handleRoleChange = async (userId: string, newRole: string) => {
    try {
      if (currentUser?.role !== 'admin') {
        toast.error('Você não tem permissão para alterar funções');
        return;
      }

      const { error } = await supabase
        .from('users')
        .update({ role: newRole })
        .eq('id', userId);

      if (error) throw error;

      setUsers(users.map(user => 
        user.id === userId ? { ...user, role: newRole } : user
      ));
      toast.success('Função do usuário atualizada com sucesso');
    } catch (error) {
      console.error('Error updating user role:', error);
      toast.error('Erro ao atualizar função do usuário');
    }
  };

  const handleBlockUser = async (userId: string, block: boolean) => {
    try {
      const { error } = await supabase
        .from('users')
        .update({ is_blocked: block })
        .eq('id', userId);

      if (error) throw error;

      // Update subscription status when blocking/unblocking user
      if (block) {
        await supabase
          .from('subscriptions')
          .update({ 
            status: 'suspended',
            payment_status: 'overdue'
          })
          .eq('user_id', userId);
      } else {
        await supabase
          .from('subscriptions')
          .update({ 
            status: 'active',
            payment_status: 'paid'
          })
          .eq('user_id', userId);
      }

      setUsers(users.map(user =>
        user.id === userId ? { ...user, is_blocked: block } : user
      ));
      toast.success(block ? 'Usuário bloqueado com sucesso' : 'Usuário desbloqueado com sucesso');
    } catch (error) {
      console.error('Error blocking/unblocking user:', error);
      toast.error('Erro ao alterar status do usuário');
    }
  };

  const handleChangePassword = async (values: z.infer<typeof passwordChangeFormSchema>) => {
    if (!changePasswordUserId) return;

    try {
      setChangingPassword(true);
      
      await changeUserPassword(changePasswordUserId, values.password);
      
      toast.success('Senha alterada com sucesso! O usuário pode fazer login com a nova senha.');
      setChangePasswordUserId(null);
      changePasswordForm.reset();
      setShowPassword(false);
      setShowConfirmPassword(false);
    } catch (error: any) {
      console.error('Error changing password:', error);
      toast.error('Erro ao alterar senha: ' + error.message);
    } finally {
      setChangingPassword(false);
    }
  };

  const getRoleIcon = (role: string) => {
    switch (role) {
      case 'admin':
        return <Shield className="h-4 w-4 text-primary" />;
      case 'parceiro':
        return <Users className="h-4 w-4 text-blue-500" />;
      default:
        return <CheckCircle className="h-4 w-4 text-muted-foreground" />;
    }
  };

  const getRoleText = (role: string) => {
    switch (role) {
      case 'admin':
        return 'Administrador';
      case 'parceiro':
        return 'Parceiro';
      default:
        return 'Vendedor';
    }
  };

  const getTabsForUser = () => {
    if (currentUser?.role === 'admin') {
      return [
        { value: 'all', label: 'Todos', count: totalUsers },
        { value: 'admin', label: 'Administradores' },
        { value: 'parceiro', label: 'Parceiros' },
        { value: 'corretor', label: 'Vendedores' },
      ];
    }
    return [];
  };

  const selectedUsers = users.filter(user => selectedUserIds.has(user.id));
  const allSelected = users.length > 0 && users.every(user => selectedUserIds.has(user.id));
  const someSelected = selectedUserIds.size > 0;
  const totalPages = Math.ceil(totalUsers / ITEMS_PER_PAGE);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold">Gerenciar Usuários</h1>
        <div className="flex gap-4">
          <Button
            variant={isBulkActionActive ? "default" : "outline"}
            onClick={handleToggleBulkActions}
            className="flex items-center gap-2"
          >
            {isBulkActionActive ? (
              <CheckSquare className="h-4 w-4" />
            ) : (
              <Square className="h-4 w-4" />
            )}
            Ações em Lote
          </Button>
          <div className="relative">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar usuários..."
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="pl-8 w-[300px]"
            />
          </div>
          <Button asChild>
            <Link to="/admin/users/new">
              <Plus className="h-4 w-4 mr-2" />
              Novo Usuário
            </Link>
          </Button>
        </div>
      </div>

      {/* Bulk Actions Panel */}
      <UserBulkActionsPanel
        selectedCount={selectedUserIds.size}
        selectedUsers={selectedUsers}
        onClearSelection={() => setSelectedUserIds(new Set())}
        onBulkActivatePlan={handleBulkActivatePlan}
        onBulkBlockUsers={handleBulkBlockUsers}
        onBulkUnblockUsers={handleBulkUnblockUsers}
        onBulkChangeRole={handleBulkChangeRole}
        loading={bulkActionLoading}
        subscriptionPlans={subscriptionPlans}
        currentUserRole={currentUser?.role || ''}
      />
      {currentUser?.role === 'admin' && (
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-4">
            {getTabsForUser().map((tab) => (
              <TabsTrigger key={tab.value} value={tab.value} className="flex items-center gap-2">
                {tab.label}
                {tab.count !== undefined && (
                  <Badge variant="secondary" className="ml-1">
                    {tab.count}
                  </Badge>
                )}
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value={activeTab} className="mt-6">
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    {isBulkActionActive && (
                      <TableHead className="w-12">
                        <Checkbox
                          checked={allSelected}
                          onCheckedChange={handleSelectAll}
                          className="border-2"
                        />
                      </TableHead>
                    )}
                    <TableHead>
                      <Button 
                        variant="ghost" 
                        onClick={() => handleSort('name')}
                        className="flex items-center gap-2 hover:text-primary"
                      >
                        Nome
                        <ArrowUpDown className="h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead>
                      <Button 
                        variant="ghost" 
                        onClick={() => handleSort('email')}
                        className="flex items-center gap-2 hover:text-primary"
                      >
                        Email
                        <ArrowUpDown className="h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead>
                      <Button 
                        variant="ghost" 
                        onClick={() => handleSort('role')}
                        className="flex items-center gap-2 hover:text-primary"
                      >
                        Função
                        <ArrowUpDown className="h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead>Criado por</TableHead>
                    <TableHead>Status do Plano</TableHead>
                    <TableHead>
                      <Button 
                        variant="ghost" 
                        onClick={() => handleSort('created_at')}
                        className="flex items-center gap-2 hover:text-primary"
                      >
                        Data de Cadastro
                        <ArrowUpDown className="h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={isBulkActionActive ? 8 : 7} className="text-center py-10 text-muted-foreground">
                        Nenhum usuário encontrado
                      </TableCell>
                    </TableRow>
                  ) : (
                    users.map((user) => (
                      <TableRow key={user.id} className={user.is_blocked ? 'bg-destructive/5' : ''}>
                        {isBulkActionActive && (
                          <TableCell>
                            <Checkbox
                              checked={selectedUserIds.has(user.id)}
                              onCheckedChange={(checked) => handleSelectUser(user.id, checked as boolean)}
                              className="border-2"
                            />
                          </TableCell>
                        )}
                        <TableCell>{user.name}</TableCell>
                        <TableCell>{user.email}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            {getRoleIcon(user.role)}
                            <span>{getRoleText(user.role)}</span>
                            {user.is_blocked && (
                              <Badge variant="destructive" className="ml-2">Bloqueado</Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          {user.creator ? user.creator.name : '-'}
                        </TableCell>
                        <TableCell>
                          <PlanStatusBadge status={user.plan_status} />
                        </TableCell>
                        <TableCell>
                          {format(new Date(user.created_at), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className={`flex justify-end gap-2 ${isBulkActionActive ? 'opacity-50 pointer-events-none' : ''}`}>
                            <Button
                              variant="outline"
                              size="sm"
                              asChild
                            >
                              <Link to={`/admin/users/${user.id}`}>
                                <Eye className="h-4 w-4 mr-2" />
                                Detalhes
                              </Link>
                            </Button>

                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setChangePasswordUserId(user.id)}
                            >
                              <Key className="h-4 w-4 mr-2" />
                              Alterar Senha
                            </Button>

                            {currentUser?.role === 'admin' && (
                              <AlertDialog>
                                <AlertDialogTrigger asChild>
                                  <Button variant="outline" size="sm">
                                    {user.role === 'admin' ? 'Remover Admin' : 'Tornar Admin'}
                                  </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                  <AlertDialogHeader>
                                    <AlertDialogTitle>Confirmar alteração de função</AlertDialogTitle>
                                    <AlertDialogDescription>
                                      Tem certeza que deseja {user.role === 'admin' ? 'remover os privilégios de administrador' : 'tornar este usuário um administrador'}?
                                    </AlertDialogDescription>
                                  </AlertDialogHeader>
                                  <AlertDialogFooter>
                                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                    <AlertDialogAction
                                      onClick={() => handleRoleChange(
                                        user.id,
                                        user.role === 'admin' ? 'corretor' : 'admin'
                                      )}
                                    >
                                      Confirmar
                                    </AlertDialogAction>
                                  </AlertDialogFooter>
                                </AlertDialogContent>
                              </AlertDialog>
                            )}

                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button variant="outline" size="sm">
                                  <Ban className="h-4 w-4 mr-2" />
                                  {user.is_blocked ? 'Desbloquear' : 'Bloquear'}
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>
                                    {user.is_blocked ? 'Desbloquear usuário' : 'Bloquear usuário'}
                                  </AlertDialogTitle>
                                  <AlertDialogDescription>
                                    {user.is_blocked
                                      ? 'O usuário poderá acessar a plataforma novamente.'
                                      : 'O usuário não poderá mais acessar a plataforma até ser desbloqueado.'}
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                  <AlertDialogAction
                                    onClick={() => handleBlockUser(user.id, !user.is_blocked)}
                                  >
                                    Confirmar
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>

                            {currentUser?.role === 'admin' && user.role !== 'admin' && (
                              <AlertDialog>
                                <AlertDialogTrigger asChild>
                                  <Button 
                                    variant="destructive" 
                                    size="sm"
                                    disabled={deleteLoading === user.id}
                                  >
                                    {deleteLoading === user.id ? (
                                      <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                      'Excluir'
                                    )}
                                  </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                  <AlertDialogHeader>
                                    <AlertDialogTitle>Excluir usuário</AlertDialogTitle>
                                    <AlertDialogDescription>
                                      Esta ação não pode ser desfeita. Todos os dados do usuário serão excluídos permanentemente.
                                    </AlertDialogDescription>
                                  </AlertDialogHeader>
                                  <AlertDialogFooter>
                                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                    <AlertDialogAction
                                      onClick={() => handleDeleteUser(user.id)}
                                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                    >
                                      Excluir
                                    </AlertDialogAction>
                                  </AlertDialogFooter>
                                </AlertDialogContent>
                              </AlertDialog>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>
        </Tabs>
      )}

      {currentUser?.role === 'parceiro' && (
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                {isBulkActionActive && (
                  <TableHead className="w-12">
                    <Checkbox
                      checked={allSelected}
                      onCheckedChange={handleSelectAll}
                      className="border-2"
                    />
                  </TableHead>
                )}
                <TableHead>
                  <Button 
                    variant="ghost" 
                    onClick={() => handleSort('name')}
                    className="flex items-center gap-2 hover:text-primary"
                  >
                    Nome
                    <ArrowUpDown className="h-4 w-4" />
                  </Button>
                </TableHead>
                <TableHead>
                  <Button 
                    variant="ghost" 
                    onClick={() => handleSort('email')}
                    className="flex items-center gap-2 hover:text-primary"
                  >
                    Email
                    <ArrowUpDown className="h-4 w-4" />
                  </Button>
                </TableHead>
                <TableHead>Status do Plano</TableHead>
                <TableHead>
                  <Button 
                    variant="ghost" 
                    onClick={() => handleSort('created_at')}
                    className="flex items-center gap-2 hover:text-primary"
                  >
                    Data de Cadastro
                    <ArrowUpDown className="h-4 w-4" />
                  </Button>
                </TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={isBulkActionActive ? 6 : 5} className="text-center py-10 text-muted-foreground">
                    Nenhum usuário encontrado
                  </TableCell>
                </TableRow>
              ) : (
                users.map((user) => (
                  <TableRow key={user.id} className={user.is_blocked ? 'bg-destructive/5' : ''}>
                    {isBulkActionActive && (
                      <TableCell>
                        <Checkbox
                          checked={selectedUserIds.has(user.id)}
                          onCheckedChange={(checked) => handleSelectUser(user.id, checked as boolean)}
                          className="border-2"
                        />
                      </TableCell>
                    )}
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {user.name}
                        {user.is_blocked && (
                          <Badge variant="destructive">Bloqueado</Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>{user.email}</TableCell>
                    <TableCell>
                      <PlanStatusBadge status={user.plan_status} />
                    </TableCell>
                    <TableCell>
                      {format(new Date(user.created_at), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className={`flex justify-end gap-2 ${isBulkActionActive ? 'opacity-50 pointer-events-none' : ''}`}>
                        <Button
                          variant="outline"
                          size="sm"
                          asChild
                        >
                          <Link to={`/admin/users/${user.id}`}>
                            <Eye className="h-4 w-4 mr-2" />
                            Detalhes
                          </Link>
                        </Button>

                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setChangePasswordUserId(user.id)}
                        >
                          <Key className="h-4 w-4 mr-2" />
                          Alterar Senha
                        </Button>

                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="outline" size="sm">
                              <Ban className="h-4 w-4 mr-2" />
                              {user.is_blocked ? 'Desbloquear' : 'Bloquear'}
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>
                                {user.is_blocked ? 'Desbloquear usuário' : 'Bloquear usuário'}
                              </AlertDialogTitle>
                              <AlertDialogDescription>
                                {user.is_blocked
                                  ? 'O usuário poderá acessar a plataforma novamente.'
                                  : 'O usuário não poderá mais acessar a plataforma até ser desbloqueado.'}
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancelar</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => handleBlockUser(user.id, !user.is_blocked)}
                              >
                                Confirmar
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Dialog para Alterar Senha */}
      <Dialog 
        open={!!changePasswordUserId} 
        onOpenChange={() => {
          setChangePasswordUserId(null);
          changePasswordForm.reset();
          setShowPassword(false);
          setShowConfirmPassword(false);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Alterar Senha do Usuário</DialogTitle>
            <DialogDescription>
              Defina uma nova senha para o usuário. A alteração será aplicada imediatamente e o usuário poderá fazer login com a nova senha.
            </DialogDescription>
          </DialogHeader>

          <Form {...changePasswordForm}>
            <form onSubmit={changePasswordForm.handleSubmit(handleChangePassword)} className="space-y-4">
              <FormField
                control={changePasswordForm.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nova Senha</FormLabel>
                    <FormControl>
                      <div className="relative">
                        <Input 
                          type={showPassword ? "text" : "password"} 
                          placeholder="Digite a nova senha"
                          {...field} 
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                          onClick={() => setShowPassword(!showPassword)}
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4 text-muted-foreground" />
                          ) : (
                            <Eye className="h-4 w-4 text-muted-foreground" />
                          )}
                        </Button>
                      </div>
                    </FormControl>
                    <FormDescription>
                      Mínimo de 6 caracteres
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={changePasswordForm.control}
                name="confirmPassword"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Confirmar Nova Senha</FormLabel>
                    <FormControl>
                      <div className="relative">
                        <Input 
                          type={showConfirmPassword ? "text" : "password"} 
                          placeholder="Confirme a nova senha"
                          {...field} 
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                          onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        >
                          {showConfirmPassword ? (
                            <EyeOff className="h-4 w-4 text-muted-foreground" />
                          ) : (
                            <Eye className="h-4 w-4 text-muted-foreground" />
                          )}
                        </Button>
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setChangePasswordUserId(null);
                    changePasswordForm.reset();
                    setShowPassword(false);
                    setShowConfirmPassword(false);
                  }}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={changingPassword}>
                  {changingPassword && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Alterar Senha
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <div className="text-sm text-muted-foreground">
            Mostrando {((currentPage - 1) * ITEMS_PER_PAGE) + 1} a {Math.min(currentPage * ITEMS_PER_PAGE, totalUsers)} de {totalUsers} usuários
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
              disabled={currentPage === 1}
            >
              Anterior
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
              disabled={currentPage === totalPages}
            >
              Próxima
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}