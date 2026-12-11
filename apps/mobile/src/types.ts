export type Client = {
  id: string;
  name: string;
  contact: string;
  phone: string;
  email: string;
  notes: string;
};

export type Service = {
  id: string;
  name: string;
  category: string;
  price_cents: number;
  price_full_cents: number | null;
  max_profiles: number;
  duration_days: number;
};

export type Profile = {
  id: string;
  account_id: string;
  name: string;
  pin: string;
  is_owner: number;
  status: 'available' | 'occupied' | 'inactive';
};

export type Account = {
  id: string;
  service_id: string;
  service_name: string;
  email: string;
  password: string;
  sale_mode: 'profile' | 'full';
  plan: string;
  cost_cents: number;
  source: string;
  renewal_date: string;
  status: 'active' | 'suspended' | 'expired';
  notes: string;
  profiles: Profile[];
};

export type Subscription = {
  id: string;
  client_id: string;
  service_id: string;
  profile_id: string | null;
  client_name: string;
  service_name: string;
  service_duration_days: number;
  sale_mode: 'profile' | 'full';
  price_cents: number;
  start_date: string;
  due_on: string;
  notes: string;
  cancelled_at: number | null;
  profile_name: string | null;
  profile_pin: string | null;
  account_email: string | null;
  account_password: string | null;
};

export type Receipt = {
  id: string;
  subscription_id: string | null;
  bank: string;
  reference: string;
  amount_cents: number;
  paid_on: string;
  summary: string;
  created_at: number;
  client_name: string | null;
  service_name: string | null;
};

export type Operator = {
  id: string;
  email: string;
  access_until: number;
  revoked_at: number | null;
};

export type Dashboard = {
  role: 'admin' | 'operator';
  clients: Client[];
  services: Service[];
  accounts: Account[];
  subscriptions: Subscription[];
  hasMore: boolean;
};

export type Page = 'Suscripciones' | 'Cuentas' | 'Clientes' | 'Servicios' | 'Herramientas' | 'Operadores';
