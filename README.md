# Financial Tracker PWA

A production-ready Vue 3 Progressive Web App for tracking income and expenses with full CRUD operations. Built with clean architecture, modular data layer, and scalable design ready for backend integration.

## Features

- ✅ **Full CRUD Operations** - Create, Read, Update, Delete transactions
- ✅ **PWA Support** - Installable, offline-capable Progressive Web App
- **[Scheduled Web Push](docs/revamp/push.md)** lets each device opt into local-time reminders delivered through Supabase Cron, Vault and Edge Functions.
- ✅ **AI Chatbot Assistant** - Intelligent financial assistant with OpenAI integration
- ✅ **IDR Currency** - Indonesian Rupiah formatting throughout
- ✅ **Modular Data Layer** - Easy to swap localStorage for Supabase/REST API
- ✅ **TypeScript** - Full type safety throughout
- ✅ **Tailwind CSS** - Modern, responsive UI
- ✅ **Font Awesome** - Beautiful icons
- ✅ **Pinia State Management** - Reactive, composable stores
- ✅ **Vue Router** - Client-side routing with lazy loading
- ✅ **Clean Architecture** - Reusable components, services, and stores

## Tech Stack

- **Vue 3** (Composition API, `<script setup>`)
- **TypeScript** - Type-safe development
- **Vite** - Fast build tool and dev server
- **Pinia** - State management
- **Vue Router 4** - Routing
- **Tailwind CSS 3** - Utility-first CSS
- **Font Awesome 7** - Icons
- **Vite PWA Plugin** - Service worker & manifest
- **OpenAI API** - AI chatbot (optional, falls back to local analysis)

## Project Structure

```
src/
├── components/
│   ├── ui/              # Reusable UI components
│   │   ├── BaseButton.vue
│   │   ├── BaseCard.vue
│   │   ├── BaseInput.vue
│   │   ├── BaseModal.vue
│   │   └── BaseSelect.vue
│   ├── transactions/     # Transaction-specific components
│   │   ├── TransactionCard.vue
│   │   ├── TransactionForm.vue
│   │   └── SummaryCard.vue
│   └── chat/            # Chatbot components
│       ├── ChatButton.vue
│       └── ChatWindow.vue
├── services/
│   ├── transactionService.ts  # Data layer (localStorage → API ready)
│   └── chatService.ts         # AI chatbot service (local or server)
├── stores/
│   ├── transaction.ts   # Pinia store for transactions
│   └── chat.ts          # Pinia store for chatbot
├── types/
│   ├── transaction.ts   # TypeScript interfaces
│   └── chat.ts          # Chat message & context types
├── utils/
│   └── currency.ts       # IDR currency formatting utilities
├── views/
│   ├── DashboardView.vue
│   ├── TransactionsView.vue
│   └── TransactionFormView.vue
└── router/
    └── index.ts
```

## Getting Started

### Installation

```bash
npm install
```

### Development

```bash
npm run dev
```

Visit `http://localhost:5173`

### Build

```bash
npm run build
```

### Preview Production Build

```bash
npm run preview
```

## Architecture

### Modular Data Layer

The `transactionService` implements an interface (`ITransactionService`) that can be easily swapped:

**Current**: `LocalStorageTransactionService` - stores data in browser localStorage

**Future**: Replace with `ApiTransactionService` or `SupabaseTransactionService`

Example API service structure is commented in `src/services/transactionService.ts`

### State Management

- **Pinia Store** (`stores/transaction.ts`) - Manages transaction state, loading, errors
- **Computed Properties** - Summary calculations, filtered lists
- **Actions** - CRUD operations that call the service layer

### Components

- **UI Components** (`components/ui/`) - Reusable, style-agnostic base components
- **Feature Components** (`components/transactions/`) - Business logic components
- **Views** (`views/`) - Page-level components with routing

## Routes

- `/` - Dashboard with summary and recent transactions
- `/transactions` - Full transaction list with filters
- `/transactions/new` - Create new transaction
- `/transactions/:id/edit` - Edit existing transaction

## Data Structure

```typescript
interface Transaction {
  id: string
  type: 'income' | 'expense'
  amount: number
  description: string
  category: string
  date: string // ISO date string
  createdAt: string // ISO timestamp
  updatedAt: string // ISO timestamp
}
```

## Currency

The app uses **Indonesian Rupiah (IDR)** for all currency displays. The `formatIDR()` utility function handles proper formatting with thousand separators and "Rp" prefix.

## AI Chatbot

The app includes an AI-powered financial assistant chatbot:

### Features

- **Floating Chat Button** - Always accessible in bottom-right corner
- **Context-Aware** - Knows your current financial summary and recent transactions
- **Modular AI Service** - Supports OpenAI API or local analysis

### Optional external chat

Minfan runs locally by default. External chat requires a server-side OpenAI key, a verified license and consent for each request. See the [release guide](docs/revamp/phase-1.md) before enabling it.

### Chat Features

- Ask about your balance, expenses, income
- Get budgeting advice
- Understand your financial patterns
- Chat history persists in localStorage

## Migrating to Backend

### Transaction Service

To replace localStorage with a backend:

1. Create new service class implementing `ITransactionService`
2. Update `src/services/transactionService.ts`:
   ```typescript
   export const transactionService: ITransactionService = new ApiTransactionService()
   ```
3. No changes needed in stores, components, or views!

### Chat Service

To use a different AI provider:

1. Create new service class implementing `IChatService`
2. Update `src/services/chatService.ts`:
   ```typescript
   export const chatService: IChatService = new AnthropicChatService()
   ```
3. Chat store and components work with any service implementation!

## PWA Features

- **Service Worker** - Caches assets for offline use
- **Web Manifest** - Installable on mobile/desktop
- **Auto-update** - Service worker updates automatically

## Supabase License Token System

The app includes a license token system for premium features using Supabase.

### Setup

Follow the [phase 1 migration and rollout guide](docs/revamp/phase-1.md). The browser only needs the public Supabase URL and publishable key. Set the admin role in server-managed app metadata. Never issue keys from the frontend or run older seed scripts.

## Deployment

### Vercel (Recommended)

1. Push code to GitHub
2. Visit [vercel.com](https://vercel.com) and login with GitHub
3. Click "Add New Project" → Import your repository
4. Framework preset: **Vite** (auto-detected)
5. Add environment variables if needed:
   - `VITE_EXTERNAL_CHAT` (optional, defaults to false)
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
6. Click "Deploy"

### Netlify

1. Push code to GitHub
2. Visit [netlify.com](https://netlify.com) and login with GitHub
3. Click "Add new site" → "Import an existing project"
4. Select your repository
5. Build settings:
   - Build command: `npm run build`
   - Publish directory: `dist`
6. Add environment variables in Site settings
7. Click "Deploy site"

### Cloudflare Pages

1. Push code to GitHub
2. Visit [dash.cloudflare.com](https://dash.cloudflare.com)
3. Go to "Pages" → "Create a project"
4. Connect to Git → Select GitHub repository
5. Build settings:
   - Framework preset: **Vite**
   - Build command: `npm run build`
   - Build output directory: `dist`
6. Add environment variables if needed
7. Click "Save and Deploy"

### Build Locally (Before Deploy)

```bash
npm install
npm run build
npm run preview
```

## Troubleshooting

### PWA Installation Issues

If the install button doesn't appear on Android Chrome:

1. **Check PWA Requirements:**
   - ✅ HTTPS (required for production)
   - ✅ Valid manifest
   - ✅ Active service worker
   - ✅ Icons available

2. **Manual Install (Android Chrome):**
   - Open Chrome menu (3 dots)
   - Select "Add to Home screen" or "Install app"

3. **Debug Steps:**
   - Open DevTools → Application → Manifest (check if valid)
   - Application → Service Workers (should be active)
   - Clear browser cache and reload
   - Unregister service worker and reload

### Build Errors

```bash
# Ensure correct Node.js version (20.19.0+ or 22.12.0+)
node --version

# Clear cache and rebuild
rm -rf node_modules dist
npm install
npm run build
```

### License Token Issues

An unavailable verifier leaves new activation pending. Confirm that the Edge Functions and database migration are deployed as a matching set. Reconcile historical manual keys against trusted issuance records before moving devices.

### Service Worker Issues

- Ensure service worker file is accessible
- Check console for errors
- Verify headers include `Service-Worker-Allowed: /`
- Clear service worker cache in DevTools

## Scripts

| Command             | Description                   |
| ------------------- | ----------------------------- |
| `npm run dev`       | Start development server      |
| `npm run build`     | Create a production build |
| `npm run preview`   | Preview production build      |
| `npm run lint`      | Check application code with ESLint         |
| `npm run type-check` | Check app, tests and build configuration |
| `npm run test:unit` | Run Vitest unit tests         |

## License

MIT
