"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shorthands = void 0;
exports.up = up;
exports.down = down;
exports.shorthands = undefined;
async function up(pgm) {
    pgm.sql('CREATE EXTENSION IF NOT EXISTS postgis');
    pgm.createTable('users', {
        id: { type: 'uuid', primaryKey: true },
        email: { type: 'text', notNull: true, unique: true },
        password_hash: { type: 'text', notNull: true },
        role: { type: 'text', notNull: true },
        email_confirmed: { type: 'boolean', default: false },
        confirm_code: { type: 'text' },
        confirm_expires: { type: 'timestamptz' },
        created_at: { type: 'timestamptz', default: pgm.func('now()') },
    });
    pgm.createTable('incidents', {
        id: { type: 'uuid', primaryKey: true },
        type: { type: 'text' },
        description: { type: 'text' },
        geom: { type: 'geometry(Point,4326)' },
        user_id: { type: 'uuid' },
        created_at: { type: 'timestamptz', default: pgm.func('now()') },
    });
    pgm.createTable('mesh_queue', {
        id: { type: 'uuid', primaryKey: true },
        type: { type: 'text', notNull: true },
        payload: { type: 'jsonb', notNull: true },
        acked: { type: 'boolean', default: false },
        created_at: { type: 'timestamptz', default: pgm.func('now()') },
        acked_at: { type: 'timestamptz' },
    });
    pgm.createIndex('incidents', 'created_at', { name: 'idx_incidents_created_at' });
    pgm.createIndex('incidents', 'user_id', { name: 'idx_incidents_user_id' });
    pgm.sql('CREATE INDEX IF NOT EXISTS idx_incidents_geom ON incidents USING GIST (geom)');
}
async function down(pgm) {
    pgm.dropTable('mesh_queue');
    pgm.dropTable('incidents', { ifExists: true, cascade: true });
    pgm.dropTable('users', { ifExists: true, cascade: true });
}
//# sourceMappingURL=1630000000000_init.js.map