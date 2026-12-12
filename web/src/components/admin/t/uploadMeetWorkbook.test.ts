import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import {
  createMeetReportAttendeeWorkbook,
  createMeetReportTemplateWorkbook,
  listMeetReportAttendees,
  readMeetReportHeadings,
  readMeetReportRows,
} from "../uploadMeetWorkbook";
import type { AttendeeUploadPreview } from "../../manageAttendeesModal/attendeeUploadWorkbook";
import {
  guessAttendeeColumnAssignments,
  inspectAttendeeWorkbook,
} from "../../manageAttendeesModal/attendeeUploadWorkbook";

function preview(rows: string[][]): AttendeeUploadPreview {
  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  return {
    columns: [],
    headerRowIndex: rows.length - 1,
    workbook: { SheetNames: ["Report"], Sheets: { Report: worksheet } },
    worksheetName: "Report",
  };
}

describe("readMeetReportHeadings", () => {
  it("reads the meet name and first date from a report", () => {
    expect(
      readMeetReportHeadings(
        preview([
          ["Meet: River Walk"],
          ["Date: 6 November 2026 – 7 November 2026"],
          ["Organiser: Alex"],
          ["Name", "Email"],
        ]),
      ),
    ).toEqual({ name: "River Walk", date: "2026-11-06", organiser: "Alex" });
  });

  it("leaves missing or invalid dates for the user to enter", () => {
    expect(
      readMeetReportHeadings(
        preview([
          ["Meet: Field Trip"],
          ["Date: 31 February 2026"],
          ["Name", "Email"],
        ]),
      ),
    ).toEqual({ name: "Field Trip" });
  });
});

describe("createMeetReportTemplateWorkbook", () => {
  it("includes the organiser example, instructions, status examples, and organisation fields", async () => {
    const file = await createMeetReportTemplateWorkbook(
      {
        name: "Trail Club",
        customField1Name: "Club",
        customField2Name: "Group",
      },
      { name: "Alex Walker", email: "alex@example.com" },
    );
    const workbook = XLSX.read(await readFile(file), { type: "array" });
    const worksheet = workbook.Sheets.Attendees;

    expect(file.name).toBe("trail-club-meet-report-template.xlsx");
    expect(worksheet.A1.v).toContain("Meet:");
    const today = new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date());
    expect(worksheet.A2.v).toBe(`Date: ${today}`);
    expect(worksheet.A3.v).toBe("Organiser: Alex Walker");
    expect(worksheet.A4.v).toBe(
      "Notes: Name and Email are required for every attendee. Any other blank fields will not prevent upload.",
    );
    expect(worksheet.A5.v).toBe(
      "Change the date to the actual date of your meet.",
    );
    expect(worksheet.A6.v).toContain("waitlisted");
    expect(worksheet.A7.v).toContain("default status will be checked-in");
    expect(worksheet.A8.v).toContain("Remove the organiser example");
    expect(worksheet["!merges"]).toHaveLength(5);
    expect(
      XLSX.utils.sheet_to_json<string[]>(worksheet, { header: 1 })[8],
    ).toEqual(["Name", "Email", "Phone", "Status", "Club", "Group"]);
    expect(worksheet.A10.v).toBe("Alex Walker");
    expect(worksheet.B10.v).toBe("alex@example.com");
    expect(worksheet.D10.v).toBe("checked-in");
    const inspectableFile = {
      name: file.name,
      arrayBuffer: () => readFile(file),
    } as File;
    const inspected = await inspectAttendeeWorkbook(inspectableFile);
    expect(inspected.headerRowIndex).toBe(8);
    const currentDate = new Date();
    expect(readMeetReportHeadings(inspected).date).toBe(
      `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}-${String(currentDate.getDate()).padStart(2, "0")}`,
    );
    expect(inspected.columns.map((column) => column.header)).toEqual([
      "Name",
      "Email",
      "Phone",
      "Status",
      "Club",
      "Group",
    ]);
    expect(
      listMeetReportAttendees(
        await readMeetReportRows(inspected),
        guessAttendeeColumnAssignments(inspected.columns),
      ),
    ).toEqual([{ name: "Alex Walker", email: "alex@example.com" }]);
  });
});

describe("listMeetReportAttendees", () => {
  it("lists imported names and emails, including an appended surname", async () => {
    const file = reportFile([
      ["Meet: Forest Walk"],
      ["Name", "Surname", "Email"],
      ["Alex", "Walker", "alex@example.com"],
    ]);
    const inspected = await inspectAttendeeWorkbook(file);
    const rows = await readMeetReportRows(inspected);

    expect(
      listMeetReportAttendees(rows, ["name", "append_to_name", "email"]),
    ).toEqual([{ name: "Alex Walker", email: "alex@example.com" }]);
  });
});

function reportFile(rows: unknown[][]) {
  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  const data = XLSX.write(
    { SheetNames: ["Report"], Sheets: { Report: worksheet } },
    { type: "array", bookType: "xlsx" },
  ) as ArrayBuffer;
  return { name: "report.xlsx", arrayBuffer: async () => data } as File;
}

function readFile(file: Blob) {
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });
}

describe("createMeetReportAttendeeWorkbook", () => {
  it("adds checked-in status when the report has no status column", async () => {
    const file = reportFile([
      ["Meet: Forest Walk"],
      ["Name", "Email"],
      ["Alex", "alex@example.com"],
    ]);
    const inspected = await inspectAttendeeWorkbook(file);
    const mapped = await createMeetReportAttendeeWorkbook(
      inspected,
      guessAttendeeColumnAssignments(inspected.columns),
      file.name,
    );
    const workbook = XLSX.read(await readFile(mapped), { type: "array" });
    const worksheet = workbook.Sheets.Report;

    expect(worksheet.C2.v).toBe("Status");
    expect(worksheet.C3.v).toBe("checked-in");
    expect(worksheet.A1.v).toBe("Meet: Forest Walk");
  });

  it("preserves explicit statuses and defaults blank statuses to checked-in", async () => {
    const file = reportFile([
      ["Name", "Email", "Status"],
      ["Alex", "alex@example.com", "rejected"],
      ["Jamie", "jamie@example.com", ""],
    ]);
    const inspected = await inspectAttendeeWorkbook(file);
    const mapped = await createMeetReportAttendeeWorkbook(
      inspected,
      guessAttendeeColumnAssignments(inspected.columns),
      file.name,
    );
    const workbook = XLSX.read(await readFile(mapped), { type: "array" });
    const worksheet = workbook.Sheets.Report;

    expect(worksheet.C2.v).toBe("rejected");
    expect(worksheet.C3.v).toBe("checked-in");
    expect(worksheet.D1).toBeUndefined();
  });
});
