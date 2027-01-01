import {sqliteTable,text,integer,index,primaryKey,uniqueIndex,check} from 'drizzle-orm/sqlite-core';
import {sql} from 'drizzle-orm';
export const learningUsage=sqliteTable('learning_usage',{
 installationId:text('installation_id').notNull(),kind:text('kind').notNull(),eventDay:text('event_day').notNull(),
 providerId:text('provider_id'),courseId:text('course_id'),receivedDay:text('received_day').notNull()
},t=>[
 check('usage_shape',sql`(${t.kind}='first_seen' AND ${t.providerId} IS NULL AND ${t.courseId} IS NULL) OR (${t.kind}='course_open' AND ${t.providerId} IS NOT NULL AND ${t.courseId} IS NOT NULL)`),
 uniqueIndex('usage_first').on(t.installationId).where(sql`${t.kind}='first_seen'`),
 uniqueIndex('usage_course').on(t.installationId,t.providerId,t.courseId,t.eventDay).where(sql`${t.kind}='course_open'`),
 index('usage_expiry').on(t.receivedDay)
]);
// Better Auth owns these four tables. Provider/course permissions remain application data.
export const user=sqliteTable('auth_user',{
 id:text('id').primaryKey(),name:text('name').notNull(),email:text('email').notNull().unique(),
 emailVerified:integer('email_verified',{mode:'boolean'}).notNull(),image:text('image'),
 createdAt:integer('created_at',{mode:'timestamp_ms'}).notNull(),updatedAt:integer('updated_at',{mode:'timestamp_ms'}).notNull()
});
export const session=sqliteTable('auth_session',{
 id:text('id').primaryKey(),expiresAt:integer('expires_at',{mode:'timestamp_ms'}).notNull(),token:text('token').notNull().unique(),
 createdAt:integer('created_at',{mode:'timestamp_ms'}).notNull(),updatedAt:integer('updated_at',{mode:'timestamp_ms'}).notNull(),
 ipAddress:text('ip_address'),userAgent:text('user_agent'),userId:text('user_id').notNull().references(()=>user.id,{onDelete:'cascade'})
},t=>[index('auth_session_user').on(t.userId)]);
export const account=sqliteTable('auth_account',{
 id:text('id').primaryKey(),accountId:text('account_id').notNull(),providerId:text('provider_id').notNull(),
 userId:text('user_id').notNull().references(()=>user.id,{onDelete:'cascade'}),accessToken:text('access_token'),refreshToken:text('refresh_token'),idToken:text('id_token'),
 accessTokenExpiresAt:integer('access_token_expires_at',{mode:'timestamp_ms'}),refreshTokenExpiresAt:integer('refresh_token_expires_at',{mode:'timestamp_ms'}),scope:text('scope'),password:text('password'),
 createdAt:integer('created_at',{mode:'timestamp_ms'}).notNull(),updatedAt:integer('updated_at',{mode:'timestamp_ms'}).notNull()
},t=>[index('auth_account_user').on(t.userId)]);
export const verification=sqliteTable('auth_verification',{
 id:text('id').primaryKey(),identifier:text('identifier').notNull(),value:text('value').notNull(),
 expiresAt:integer('expires_at',{mode:'timestamp_ms'}).notNull(),createdAt:integer('created_at',{mode:'timestamp_ms'}).notNull(),updatedAt:integer('updated_at',{mode:'timestamp_ms'}).notNull()
},t=>[index('auth_verification_identifier').on(t.identifier)]);
export const requestLimits=sqliteTable('platform_request_limits',{
 scope:text('scope').notNull(),keyHash:text('key_hash').notNull(),windowStart:integer('window_start').notNull(),count:integer('count').notNull()
},t=>[primaryKey({columns:[t.scope,t.keyHash,t.windowStart]}),index('platform_request_limits_window').on(t.windowStart)]);
