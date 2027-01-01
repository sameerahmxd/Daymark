// Supply the Gen 3 backend client only in a build that opts into cloud backups.
export function privateBackups(client) {
  const table = () => client.from("daymark_snapshots");
  return {
    session: () => client.auth.getSession(),
    register: (email, password) => client.auth.signUp.email({ email, password }),
    signIn: (email, password) => client.auth.signIn.email({ email, password }),
    signOut: () => client.auth.signOut(),
    list: () => table().select("id, created_at").order("created_at", { ascending: false }),
    save: (planner) => table().insert({ planner }),
    read: (id) => table().select("planner").eq("id", id),
    remove: (id) => table().delete().eq("id", id),
  };
}
