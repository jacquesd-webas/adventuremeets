import type { Knex } from "knex";

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable("templates", (table) => {
    table
      .uuid("owner_id")
      .nullable()
      .references("id")
      .inTable("users")
      .onDelete("SET NULL");
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable("templates", (table) => {
    table.dropColumn("owner_id");
  });
}
