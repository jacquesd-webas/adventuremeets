export {};

describe("Custom message recipients", () => {
  it("checks in everyone before messaging only invited attendees", () => {
    const unique = Date.now();
    const meetName = `Custom Recipients ${unique}`;
    const subject = `Invitation update ${unique}`;
    const body = `Message for invited attendees ${unique}`;
    const signedUp = {
      name: `Signed Up ${unique}`,
      email: `custom.signedup.${unique}@example.com`,
      phone: `555${Math.floor(1000000 + Math.random() * 9000000)}`,
    };
    const walkIn = {
      name: `Walk In ${unique}`,
      email: `custom.walkin.${unique}@example.com`,
      phone: `555${Math.floor(1000000 + Math.random() * 9000000)}`,
    };
    const invited = [
      { name: "Custom Invited One", email: "custom.invited.one@example.com" },
      { name: "Custom Invited Two", email: "custom.invited.two@example.com" },
    ];
    let invitedIds: string[] = [];

    const logIn = () => {
      cy.visit("/login");
      cy.get('input[type="email"]').type("bob@nowhere.com");
      cy.get('input[type="password"]').type("Password123!");
      cy.contains("button", "Login").click();
      cy.url().should("match", /\/$/);
    };

    const openMeetRowMenu = () => {
      cy.contains(meetName)
        .scrollIntoView()
        .parents('[role="row"]')
        .first()
        .within(() => {
          cy.get('svg[data-testid="MoreVertIcon"]').parent("button").click();
        });
    };

    const openAttendeeMessages = (name: string) => {
      cy.contains('[role="button"]', name).click();
      cy.get('[aria-label="Message attendee"]').first().click();
    };

    const acceptAttendee = (name: string) => {
      cy.contains('[role="button"]', name).click();
      cy.contains("button", "Accept").click();
      cy.wait("@acceptAttendee")
        .its("response.body.attendee.status")
        .should("eq", "confirmed");
    };

    logIn();
    cy.createMinimalMeet({
      meetName,
      description: "Meet for custom message recipient filtering.",
      allowWalkins: true,
    }).as("shareLink");

    cy.visitMeetsList();
    openMeetRowMenu();
    cy.contains('[role="menuitem"]', /^Attendees$/).click();
    cy.intercept("POST", "**/api/v1/meets/*/attendees/upload").as(
      "inviteUpload",
    );
    cy.get('input[type="file"]').selectFile(
      "fixtures/custom-message-invited.xlsx",
      { force: true },
    );
    cy.wait("@inviteUpload").then(({ response }) => {
      expect(response?.statusCode, JSON.stringify(response?.body)).to.eq(201);
      expect(response?.body?.created).to.eq(2);
    });
    cy.intercept("PATCH", "**/api/v1/meets/*/attendees/*").as("acceptAttendee");
    invited.forEach(({ name }) => acceptAttendee(name));
    cy.get('[data-testid="close-attendees-modal"]').click();
    cy.contains("Notify attendees?").should("be.visible");
    cy.contains("button", "Later").click();

    cy.logout();
    cy.wait(11000);
    cy.get("@shareLink").then((shareLink) => {
      cy.visit(String(shareLink));
    });
    cy.get('input[placeholder="Your name"]').clear().type(signedUp.name);
    cy.get('input[placeholder="you@example.com"]').clear().type(signedUp.email);
    cy.get('input[placeholder="Mobile phone number"]')
      .clear()
      .type(signedUp.phone);
    cy.intercept("POST", "**/api/v1/meets/*/attendees").as("signedUp");
    cy.contains("button", "Submit application").click();
    cy.wait("@signedUp")
      .its("response.body.attendee.signupMethod")
      .should("eq", "S");

    logIn();
    cy.visitMeetsList();
    openMeetRowMenu();
    cy.contains('[role="menuitem"]', /^Attendees$/).click();
    cy.intercept("PATCH", "**/api/v1/meets/*/attendees/*").as("acceptAttendee");
    acceptAttendee(signedUp.name);
    cy.get('[data-testid="close-attendees-modal"]').click();
    cy.contains("Notify attendees?").should("be.visible");
    cy.contains("button", "Later").click();
    openMeetRowMenu();
    cy.contains('[role="menuitem"]', "Close meet").click();
    cy.contains("button", "Close meet").click();
    openMeetRowMenu();
    cy.contains('[role="menuitem"]', "Check-in").click();
    cy.intercept("PATCH", "**/api/v1/meets/*/attendees/*").as(
      "checkInAttendee",
    );
    [
      "bob@nowhere.com",
      ...invited.map(({ name }) => name),
      signedUp.name,
    ].forEach((name) => {
      cy.contains("li", name).click();
      cy.wait("@checkInAttendee")
        .its("response.body.attendee.status")
        .should("eq", "checked-in");
    });
    cy.get('[aria-label="Show self check-in QR code"]').click();
    cy.contains("Self check-in QR code").should("be.visible");
    cy.contains("/meets/")
      .invoke("text")
      .then((url) => cy.wrap(url.trim()).as("selfCheckinUrl"));

    cy.clearAllCookies();
    cy.clearAllLocalStorage();
    cy.clearAllSessionStorage();
    cy.get("@selfCheckinUrl").then((url) => cy.visit(String(url)));
    cy.get('input[placeholder="Your name"]').clear().type(walkIn.name);
    cy.get('input[placeholder="you@example.com"]').clear().type(walkIn.email);
    cy.get('input[placeholder="Mobile phone number"]')
      .clear()
      .type(walkIn.phone);
    cy.contains("No matches found yet").should("be.visible");
    cy.contains("button", "Register").click();
    cy.intercept("POST", "**/api/v1/meets/*/attendees").as("walkInSignup");
    cy.contains("button", "Submit application").click();
    cy.wait("@walkInSignup")
      .its("response.body.attendee")
      .should("include", { signupMethod: "W", status: "checked-in" });

    logIn();
    cy.visitMeetsList();
    openMeetRowMenu();
    cy.intercept("GET", "**/api/v1/meets/*/attendees").as("attendeeList");
    cy.contains('[role="menuitem"]', /^Attendees$/).click();
    cy.wait("@attendeeList").then(({ response }) => {
      const attendees = response?.body?.attendees as Array<{
        id: string;
        email: string;
        status: string;
        signupMethod?: string;
      }>;
      expect(attendees).to.have.length(5);
      expect(
        attendees.every((attendee) => attendee.status === "checked-in"),
      ).to.eq(true);
      invited.forEach(({ email }) => {
        expect(
          attendees.find((attendee) => attendee.email === email)?.signupMethod,
        ).to.eq("I");
      });
      expect(
        attendees.find((attendee) => attendee.email === signedUp.email)
          ?.signupMethod,
      ).to.eq("S");
      expect(
        attendees.find((attendee) => attendee.email === walkIn.email)
          ?.signupMethod,
      ).to.eq("W");
      invitedIds = attendees
        .filter((attendee) =>
          invited.some(({ email }) => email === attendee.email),
        )
        .map((attendee) => attendee.id);
      expect(invitedIds).to.have.length(2);
    });

    cy.contains("button", "Send Message to All Attendees").click();
    cy.contains("label", "Custom")
      .find('input[type="checkbox"]')
      .check({ force: true });
    cy.contains('[role="dialog"]', "Custom recipients")
      .contains("label", "Origin")
      .parent()
      .find('[role="combobox"]')
      .click();
    cy.contains('[role="option"]', "Was invited").click();
    cy.get("body").type("{esc}");
    cy.contains('[role="dialog"]', "Custom recipients")
      .contains("button", "Apply")
      .click();
    cy.contains("2 matching attendees").should("be.visible");
    cy.contains('[role="dialog"]', "Send message").within(() => {
      cy.contains("label", "Subject")
        .invoke("attr", "for")
        .then((fieldId) =>
          cy.get(`input[id="${fieldId}"]`).clear().type(subject),
        );
      cy.contains("label", "Message")
        .invoke("attr", "for")
        .then((fieldId) =>
          cy.get(`textarea[id="${fieldId}"]`).clear().type(body),
        );
    });

    cy.intercept("POST", "**/api/v1/meets/*/message").as("sendFilteredMessage");
    cy.contains('[role="dialog"]', "Send message")
      .contains("button", /^Send$/)
      .click();
    cy.wait(["@sendFilteredMessage", "@sendFilteredMessage"]).then(
      (requests) => {
        const sentIds = requests.flatMap(
          ({ request }) => request.body.attendeeIds as string[],
        );
        expect(sentIds.sort()).to.deep.eq(invitedIds.sort());
        requests.forEach(({ response }) =>
          expect(response?.statusCode).to.eq(201),
        );
      },
    );

    invited.forEach(({ name }) => {
      openAttendeeMessages(name);
      cy.contains(subject).should("be.visible");
      cy.contains(body).should("be.visible");
    });
    [signedUp, walkIn].forEach(({ name }) => {
      openAttendeeMessages(name);
      cy.contains(subject).should("not.exist");
    });
  });
});
