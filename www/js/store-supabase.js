// supabase-js 2.120.0 (from npm, dist/umd), saved in the app so it also opens with no internet.
import './vendor/supabase.js';
const { createClient } = self.supabase;

// Online store: accounts and tasks live in Supabase, shared across devices.
export function createSupabaseStore(cfg) {
  const sb = createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true },
  });
  const emailFor = (username) => `${username}@${cfg.EMAIL_DOMAIN}`;

  function check(error) {
    if (error) throw new Error(error.message);
  }

  async function loadProfile(user) {
    const { data, error } = await sb
      .from('profiles')
      .select('username, created_at, avatar_url')
      .eq('id', user.id)
      .single();
    check(error);
    return { id: user.id, username: data.username, created_at: data.created_at, avatar_url: data.avatar_url };
  }

  return {
    mode: 'online',

    async currentUser() {
      const { data } = await sb.auth.getSession();
      return data.session ? loadProfile(data.session.user) : null;
    },

    async signUp(username, password) {
      const { data, error } = await sb.auth.signUp({
        email: emailFor(username),
        password,
        options: { data: { username } },
      });
      if (error) {
        if (/already registered/i.test(error.message)) throw new Error('That username is taken.');
        throw new Error(error.message);
      }
      if (!data.session) {
        throw new Error(
          'Account created, but Supabase is asking for email confirmation. Turn off "Confirm email" in Supabase (see README), then sign in.'
        );
      }
      return loadProfile(data.user);
    },

    async signIn(username, password) {
      const { data, error } = await sb.auth.signInWithPassword({ email: emailFor(username), password });
      if (error) {
        if (/invalid login/i.test(error.message)) throw new Error('Wrong username or password.');
        throw new Error(error.message);
      }
      return loadProfile(data.user);
    },

    async signOut() {
      await sb.auth.signOut();
    },

    // Settings → Password. The current password is checked first (signing in again with it),
    // so someone holding an unlocked phone can't change it. Supabase keeps only a hash.
    async changePassword(current, next) {
      const { data: auth } = await sb.auth.getUser();
      if (!auth.user) throw new Error('Not signed in.');
      const check = await sb.auth.signInWithPassword({ email: auth.user.email, password: current });
      if (check.error) {
        if (/invalid login/i.test(check.error.message)) throw new Error('Your current password is wrong.');
        throw new Error(check.error.message);
      }
      const { error } = await sb.auth.updateUser({ password: next });
      if (error) {
        if (/different from the old/i.test(error.message)) throw new Error('Pick a password different from your current one.');
        throw new Error(error.message);
      }
    },

    // dataUrl: a small JPEG made by the app. Uploads it to the "avatars" bucket
    // under the user's own folder and saves the public link on their profile.
    async setAvatar(dataUrl) {
      const { data: auth } = await sb.auth.getUser();
      if (!auth.user) throw new Error('Not signed in.');
      const blob = await (await fetch(dataUrl)).blob();
      const path = `${auth.user.id}/avatar.jpg`;
      const up = await sb.storage.from('avatars').upload(path, blob, {
        upsert: true,
        contentType: 'image/jpeg',
        cacheControl: '3600',
      });
      check(up.error);
      const { data } = sb.storage.from('avatars').getPublicUrl(path);
      const url = `${data.publicUrl}?v=${Date.now()}`; // new link so phones don't show the old photo
      const { error } = await sb.from('profiles').update({ avatar_url: url }).eq('id', auth.user.id);
      check(error);
      return url;
    },

    async listTasks() {
      const { data, error } = await sb.from('tasks').select('*').order('created_at');
      check(error);
      return data;
    },

    async addTask(title, due_date, id) {
      const row = id ? { id, title, due_date } : { title, due_date };
      const { data, error } = await sb.from('tasks').insert(row).select().single();
      check(error);
      return data;
    },

    async updateTask(id, patch) {
      const { data, error } = await sb.from('tasks').update(patch).eq('id', id).select().single();
      check(error);
      return data;
    },

    async deleteTask(id) {
      const { error, count } = await sb.from('tasks').delete({ count: 'exact' }).eq('id', id);
      check(error);
      if (!count) throw new Error("This task can't be deleted any more.");
    },

    async listProfiles() {
      const { data, error } = await sb.from('profiles').select('username, created_at, avatar_url').order('created_at');
      check(error);
      return data;
    },

    async listHabits() {
      const { data, error } = await sb.from('habits').select('*').eq('archived', false).order('created_at');
      check(error);
      return data;
    },

    async addHabit({ id, name, target, unit }) {
      const row = id ? { id, name, target, unit } : { name, target, unit };
      const { data, error } = await sb.from('habits').insert(row).select().single();
      check(error);
      return data;
    },

    async archiveHabit(id) {
      const { error } = await sb.from('habits').update({ archived: true }).eq('id', id);
      check(error);
    },

    async listHabitLogs(since) {
      const { data, error } = await sb.from('habit_logs').select('habit_id, d, value').gte('d', since);
      check(error);
      return data;
    },

    async setHabitLog(habit_id, d, value) {
      const { data, error } = await sb
        .from('habit_logs')
        .upsert({ habit_id, d, value }, { onConflict: 'habit_id,d' })
        .select('habit_id, d, value')
        .single();
      check(error);
      return data;
    },

    // [{ username, d, total, done }] for every member. Counts only, no titles.
    async dayCounts() {
      const { data, error } = await sb.rpc('day_counts');
      check(error);
      return data;
    },
  };
}
