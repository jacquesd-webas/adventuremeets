import type { Knex } from "knex";

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable("organizations", (table) => {
    table.string("payment_provider");
    table.string("payment_client_id");
    table.text("payment_client_secret");
    table.string("payment_baseurl");
    table.text("payment_webhook_secret");
  });

  await knex.schema.alterTable("meet_attendees", (table) => {
    table.bigInteger("amount_due_cents").notNullable().defaultTo(0);
    table.bigInteger("amount_paid_cents").notNullable().defaultTo(0);
  });

  // Backfill accepted attendees and preserve manually recorded paid flags.
  await knex.raw(`
    UPDATE meet_attendees AS a
    SET amount_due_cents = CASE
          WHEN a.status IN ('confirmed', 'checked-in', 'attended')
            OR a.paid_full_at IS NOT NULL OR a.paid_deposit_at IS NOT NULL
          THEN COALESCE(m.cost_cents, 0)
          ELSE 0
        END,
        amount_paid_cents = CASE
          WHEN a.paid_full_at IS NOT NULL THEN COALESCE(m.cost_cents, 0)
          WHEN a.paid_deposit_at IS NOT NULL THEN COALESCE(m.deposit_cents, 0)
          ELSE 0
        END
    FROM meets AS m
    WHERE m.id = a.meet_id
  `);

  await knex.schema.createTable("attendee_payments", (table) => {
    table.uuid("id").primary().defaultTo(knex.raw("gen_random_uuid()"));
    table
      .uuid("org_id")
      .notNullable()
      .references("id")
      .inTable("organizations")
      .onDelete("RESTRICT");
    table
      .uuid("meet_id")
      .notNullable()
      .references("id")
      .inTable("meets")
      .onDelete("RESTRICT");
    table
      .uuid("attendee_id")
      .notNullable()
      .references("id")
      .inTable("meet_attendees")
      .onDelete("RESTRICT");
    table.string("provider").notNullable();
    table.string("merchant_reference").notNullable().unique();
    table.string("provider_link_id").unique();
    table.string("provider_payment_id").unique();
    table.bigInteger("amount_cents").notNullable();
    table.string("status").notNullable().defaultTo("initiating");
    table.text("payment_url");
    table.timestamp("expires_at", { useTz: true });
    table.timestamp("paid_at", { useTz: true });
    table
      .timestamp("created_at", { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
    table
      .timestamp("updated_at", { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
    table.index(["attendee_id", "status"]);
  });
  await knex.raw(`
    CREATE UNIQUE INDEX attendee_payments_one_open_link
    ON attendee_payments (attendee_id)
    WHERE status IN ('initiating', 'pending')
  `);
}

export async function down(knex: Knex): Promise<void> {
  const payment = await knex("attendee_payments").first("id");
  if (payment) {
    throw new Error(
      "Cannot roll back payment tables while payment records exist",
    );
  }
  await knex.schema.dropTableIfExists("attendee_payments");
  await knex.schema.alterTable("meet_attendees", (table) => {
    table.dropColumns("amount_due_cents", "amount_paid_cents");
  });
  await knex.schema.alterTable("organizations", (table) => {
    table.dropColumns(
      "payment_provider",
      "payment_client_id",
      "payment_client_secret",
      "payment_baseurl",
      "payment_webhook_secret",
    );
  });
}
