import { readFile } from "node:fs/promises";
import { cloudEnvironment, connectCloud } from "./database/cloud.mjs";

const [action, target] = process.argv.slice(2);
if (!["bootstrap", "verify", "revoke"].includes(action) || !target)
  throw Error("Usage: node scripts/admin-access.mjs bootstrap|verify|revoke 'AUTH_UUID_OR_EMAIL'");
const env = await cloudEnvironment();
const db = await connectCloud(env);
try {
  if (action === "bootstrap") {
    await db.query("select set_config('machmo.bootstrap_admin',$1,false)", [target]);
    await db.query(await readFile("scripts/bootstrap-admin.sql", "utf8"));
    const result = await db.query("select u.id as user_id,u.email,r.name as assigned_role,ur.assigned_at,ur.assigned_by from public.user_roles ur join public.roles r on r.id=ur.role_id join auth.users u on u.id=ur.user_id where ur.user_id=(select case when $1 ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then $1::uuid else (select id from auth.users where lower(email)=lower($1)) end) and r.name='admin'", [target]);
    console.log(JSON.stringify(result.rows, null, 2));
  } else {
    const predicate = "(u.id::text = $1 or lower(u.email) = lower($1))";
    if (action === "revoke") {
      const result = await db.query(`delete from public.user_roles ur using auth.users u, public.roles r where ur.user_id=u.id and ur.role_id=r.id and r.name='admin' and ${predicate} returning ur.user_id`, [target]);
      console.log(JSON.stringify(result.rows, null, 2));
    } else {
      const result = await db.query(`select u.id as user_id, u.email, r.name as assigned_role, ur.assigned_at from public.user_roles ur join auth.users u on u.id=ur.user_id join public.roles r on r.id=ur.role_id where ${predicate} order by r.name`, [target]);
      console.log(JSON.stringify(result.rows, null, 2));
    }
  }
} finally {
  await db.end();
}
