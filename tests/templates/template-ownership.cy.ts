export {};

const logIn = (email: string) => {
  cy.visit("/login");
  cy.get('input[type="email"]').first().type(email);
  cy.get('input[type="password"]').first().type("Password123!");
  cy.contains("button", "Login").click();
};

const openTemplates = () => {
  cy.contains("button", "Admin").click();
  cy.contains('[role="menuitem"]', "Templates").click();
  cy.url().should("include", "/templates");
};

const createTemplate = (name: string, owner?: "Organisation" | "Me") => {
  cy.contains("button", "Create template").click();
  cy.get('[role="dialog"]').within(() => {
    cy.contains("label", "Name").parent().find("input").type(name);
    if (owner) {
      cy.get('[role="combobox"]').click();
    } else {
      cy.contains("label", "Owner").should("not.exist");
    }
  });
  if (owner) cy.contains('[role="option"]', owner).click();
  cy.get('[data-testid="create-template-submit"]').click();
  cy.get('[role="dialog"]').should("not.exist");
  cy.contains('[role="row"]', name).should("be.visible");
};

describe("Template ownership", () => {
  it("shares Alice's organisation template with Bob while keeping personal templates private", () => {
    const apiBaseUrl = Cypress.env("API_BASEURL") || "http://localhost:8000";
    const unique = Date.now();
    const sharedName = `Shared template ${unique}`;
    const aliceName = `Alice personal template ${unique}`;
    const bobName = `Bob personal template ${unique}`;

    logIn("alice@nowhere.com");
    cy.contains("Choose organisation").should("be.visible");
    cy.get('[role="combobox"]').click();
    cy.contains('[role="option"]', "Summit Explorers").click();
    cy.contains("button", "Choose").click();
    openTemplates();
    cy.url().then((url) => {
      const organizationId = url.match(
        /organizations\/([^/]+)\/templates/,
      )?.[1];
      expect(organizationId).to.be.a("string").and.not.be.empty;
      cy.wrap(organizationId).as("organizationId");
    });

    createTemplate(sharedName, "Organisation");
    cy.contains('[role="row"]', sharedName).should("contain", "Organisation");
    createTemplate(aliceName, "Me");
    cy.contains('[role="row"]', aliceName).should("contain", "You");
    cy.get("@organizationId").then((organizationId) => {
      cy.window().then((win) => {
        cy.request({
          url: `${apiBaseUrl}/api/v1/organizations/${organizationId}/templates`,
          headers: {
            Authorization: `Bearer ${win.localStorage.getItem("accessToken")}`,
          },
        }).then(({ body }) => {
          const template = body.templates.find(
            (item: { name: string }) => item.name === aliceName,
          );
          expect(template?.id).to.be.a("string");
          cy.wrap(template.id).as("aliceTemplateId");
        });
      });
    });

    cy.logout();
    logIn("bob@nowhere.com");
    cy.contains("Dashboard").should("be.visible");
    openTemplates();
    cy.contains('[role="row"]', sharedName).should("be.visible");
    cy.contains('[role="row"]', aliceName).should("not.exist");
    createTemplate(bobName);
    cy.contains('[role="row"]', bobName).should("contain", "You");

    cy.get("@organizationId").then((organizationId) => {
      cy.window().then((win) => {
        const token = win.localStorage.getItem("accessToken");
        expect(token).to.be.a("string").and.not.be.empty;
        const headers = { Authorization: `Bearer ${token}` };
        cy.request({
          method: "POST",
          url: `${apiBaseUrl}/api/v1/organizations/${organizationId}/templates`,
          headers,
          body: {
            name: `Bob shared template ${unique}`,
            ownerScope: "organization",
          },
          failOnStatusCode: false,
        })
          .its("status")
          .should("eq", 403);
        cy.request({
          url: `${apiBaseUrl}/api/v1/organizations/${organizationId}/templates`,
          headers,
        }).then(({ body }) => {
          const names = body.templates.map(
            (template: { name: string }) => template.name,
          );
          expect(names).to.include.members([sharedName, bobName]);
          expect(names).not.to.include(aliceName);
        });
        cy.get("@aliceTemplateId").then((templateId) => {
          cy.request({
            url: `${apiBaseUrl}/api/v1/organizations/${organizationId}/templates/${templateId}`,
            headers,
            failOnStatusCode: false,
          })
            .its("status")
            .should("eq", 404);
        });
      });
    });
  });
});
