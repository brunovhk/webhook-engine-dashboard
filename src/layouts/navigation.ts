import {
  FlaskConical,
  Inbox,
  LayoutDashboard,
  Radio,
  Webhook,
} from 'lucide-react';

export const navigationItems = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/endpoints', label: 'Endpoints', icon: Webhook },
  { to: '/events', label: 'Events', icon: Radio },
  { to: '/dlq', label: 'DLQ', icon: Inbox },
  { to: '/playground', label: 'Playground', icon: FlaskConical },
] as const;
