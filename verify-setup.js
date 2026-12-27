// Run with node --env-file=.env verify-setup.js. Never print keys or query user records.
const ready = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY'].every(name => !!process.env[name])
if (!ready) process.exitCode = 1
console.log(ready ? 'Client configuration present.' : 'Missing Supabase client configuration.')
console.log('Test database permissions in staging with supabase/tests/licenses.sql.')
