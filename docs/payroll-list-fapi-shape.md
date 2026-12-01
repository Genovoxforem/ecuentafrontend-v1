# Answer shapes the frontend now reads from the existing payroll fapi files

Date: 28 Nov 2026. For the backend team.

## Why this file exists

These fapi files exist on newecuenta: each answers **401** without a key, so the file is there. Nobody has documented what they return.

The React app is now wired to them. Each page asks the fapi first. When the answer is in the shape below, the page shows it, with no session cookie and no HTML. When it isn't (an error, or another shape), the page falls back to the classic PHP page as before. **Nothing changes for users until the backend answers in this shape. From then on, the classic page is no longer read.**

| fapi file (exists, 401 without key) | React page | Frontend reader |
| --- | --- | --- |
| `payroll/fapi/award.php` | Payroll > Employee Award | `src/features/payroll/payrollLists.queries.ts` |
| `payroll/fapi/transfers.php` | Payroll > Employee Transfers | same |
| `payroll/fapi/resignations.php` | Payroll > Employee Resignation | same |
| `payroll/fapi/travel.php` | Payroll > Employee Travel | same |
| `payroll/fapi/complaints.php` | Payroll > Employee Complaints | same |
| `payroll/fapi/warnings.php` | Payroll > Employee Warnings | same |
| `payroll/fapi/terminations.php` | Payroll > Employee Termination | same |
| `payroll/fapi/indicator.php` | Payroll > Indicator | same |
| `payroll/fapi/appraisal.php` | Payroll > Appraisal | same |
| `payroll/fapi/manage_salary_list.php` | Payroll > Manage Salary List (and the Make Payment form, which looks up each employee's salary type and basic salary here) | same |
| `payroll/fapi/mark_attendance.php` | Payroll > Mark Attendance (rows and the Assign Shift panel) | `src/features/payroll/markAttendanceFapi.ts` |

Every answer uses the usual fapi envelope `{"success": true, "data": {...}, "message": "", "errors": null}` and the X-API-Key header. Below, "answer" means `data`.

## 1. The 10 payroll list files (GET, no parameter)

Each one should return the same table its classic page prints in `table#example`: the same columns, in the same order, with one row per record.

```json
{
  "columns": ["#", "Employee Name", "Award Name", "Gift", "Cash Price", "Month", "Description"],
  "items": [
    { "id": 12, "cells": ["1", "John Banda", "Best Seller", "Watch", "500.00", "November 2026", "Q3 target"] },
    { "id": 13, "cells": ["2", "Mary Phiri", "Punctuality", "", "0.00", "October 2026", ""] }
  ]
}
```

(The column names above only illustrate the form. Use the headers the classic page prints.)

Rules:
- **`columns`:** the classic table's header texts, in order. Leave out the "Action" column: the app adds its own Delete button.
- **`items[].id`:** the record's rowid. The app's Delete sends it to `payroll/ajax.php?<deleteParam>=<id>`, as the classic button does.
- **`items[].cells`:** one plain-text value per column, in column order. No HTML. Dates and amounts formatted as the classic page prints them, because the list sorts and exports these texts.
- **`manage_salary_list.php`:** keep the column names **Employee Name**, **Salary Type** and **Basic Salary** exactly. The Make Payment form finds its values by those names.
- **Empty list:** `{"columns": [...], "items": []}`.
- **Paging:** the classic page returns every row, so return every row (or honour `limit=0`). If you add `pagination`, the app ignores it today.

A plain record list is accepted too: `{"items": [{"id": 12, "employee_name": "John Banda", "award_name": "...", ...}]}`. The field names then become the column titles (`employee_name` becomes "Employee Name"). The first form is preferred, because it keeps the classic column titles and their order exactly.

Check (should print the columns and the row count):

```bash
curl -s -H "X-API-Key: $KEY" "https://newecuenta.bizzexperts.com/payroll/fapi/award.php" | jq '{columns: .data.columns, rows: (.data.items | length)}'
```

## 2. `payroll/fapi/mark_attendance.php`

### 2.1 Rows: `GET ?action=rows&date=YYYY-MM-DD&entity_type=<entity>&employee=All`

This is the same data as the classic fragment `payroll/mark_attendance_ajax.php?enterAttendance=1` (parameters `att_date`, `TypesOfEntity`, `ListofEmployee`).

```json
{
  "rows": [
    {
      "kind": "assignable",
      "employee_id": 7,
      "name": "John Banda",
      "designation": "Cashier",
      "clock_in": "08:00:00",
      "clock_out": "17:00:00",
      "attendance_id": "",
      "shift_id": "2",
      "holiday_tbl_id": "",
      "requested_leave": ""
    },
    {
      "kind": "unmapped",
      "employee_id": 9,
      "name": "Mary Phiri",
      "designation": "Driver",
      "message": "The selected date (2026-11-28) is not mapped in shift"
    }
  ],
  "reason_options": [{ "value": "1", "label": "Sick" }, { "value": "2", "label": "Personal" }]
}
```

- **`kind`:** `"assignable"` when a shift covers the date, which is when the classic page shows Present / Absent / Permission. `"unmapped"` when it doesn't, which is the classic red "Shift Not Assigned" or "not mapped in shift" line. For `"unmapped"`, put the classic page's exact text in `message`.
- **`clock_in` / `clock_out`:** the employee's shift times, `HH:MM` or `HH:MM:SS`.
- **`attendance_id`, `shift_id`, `holiday_tbl_id`, `requested_leave`:** the hidden fields the classic page sends back on save. Return them as text, using `""` when empty.
- **`reason_options`:** the absence-reason select of the classic page.
- **Invalid rows:** if any row has an unknown `kind` or no `employee_id`, the app ignores the whole answer and reads the classic page.

### 2.2 Assign Shift panel: `GET ?action=shift_options`

```json
{ "shifts": [{ "value": "2", "label": "Morning (08:00 - 17:00)" }, { "value": "3", "label": "Night (20:00 - 06:00)" }] }
```

This is the `select#shifts` list of the classic `payroll/mark_attendance.php`.

### 2.3 Still classic: the writes

The save (`payroll/saveAttendance.php`) and the shift assignment (`payroll/ajax_search.php?assignshift=1`) have no fapi, and both answer 404 under `payroll/fapi/`. Until they do, saving still needs the classic session. Proposed: `POST payroll/fapi/mark_attendance.php?action=save` with `{date, rows: [{employee_id, status: "present"|"absent"|"permission", reason, clock_in, clock_out, attendance_id, shift_id, holiday_tbl_id, requested_leave}]}`, and `?action=assign_shift` with `{employee_id, shift_id, date_from, date_to}`. Both answer `{saved: n}` or 422 with `errors`.

## 3. Existing files still not read by React

- **`payroll/fapi/generate_payslip.php`:** the Generate Payslip page has no data source yet. The backend needs to say what the file returns (the employees and amounts for a month?) and which writes it takes.
- **`accountancy/fapi/area.php`:** the classic Accounting Area page has no data, while this file returns steps and progress. Publish one answer and the page will show it.
- **`admin/fapi/mail_templates.php` / `email_senderprofiles.php`:** they exist, but the 25 Nov check found the templates file is not equal to the classic page. Profiles are already read from the fapi. Templates and both writers still use the classic page.
- **`expensereport/fapi/card.php`, `note.php`, `document.php`:** they exist. newecuenta has no expense report, so no answer could be compared.

## 4. How to confirm

1. Make each file answer in the shape above.
2. Run the `curl` check for each file.
3. Open the React page. Then, in the browser's Network tab, check that the page calls `/payroll/fapi/<file>.php` and no longer calls `/payroll/<file>.php`.
