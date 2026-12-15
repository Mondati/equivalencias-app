const url = 'https://lsiubgttyhpwahchywwf.supabase.co';
const key = 'sb_publishable_hYLEol3oXitLzpf_3vwYug_x4EmTlEG';
export const db = window.supabase?.createClient(url, key, {
  auth: { flowType: 'pkce' },
});

export async function login() {
  const { error } = await db.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: new URL('./', location.href).href,
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error) throw error;
}

export async function manager() {
  const { data: { session }, error } = await db.auth.getSession();
  if (error) throw error;
  if (!session) return null;
  const access = await db.rpc('es_gestor').throwOnError();
  if (!access.data) {
    await logout();
    return false;
  }
  return session.user;
}

export async function logout() {
  const { error } = await db.auth.signOut({ scope: 'local' });
  if (error) throw error;
}
