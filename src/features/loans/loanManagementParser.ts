// The types of the custom Loan Management plugin's New Loan form and list (custom/loanmanagement). Since 4 Dec 2026 every value comes from
// custom/loanmanagement/fapi (loans.queries.ts); the classic page parsers that lived here were removed.

export interface LoanManagementOption {
  value: string
  label: string
}

export interface LoanManagementRow {
  loanId: string
  loanProduct: string
  borrower: string
  contactNo: string
  releaseDate: string
  appliedAmount: string
  status: string
}

export interface LoanManagementForm {
  // The real form's own readonly "Loan ID" field, server-generated fresh on
  // every page load (e.g. "001") — sent back as-is with the create POST.
  nextLoanId: string
  productOptions: LoanManagementOption[]
  borrowerOptions: LoanManagementOption[]
  currencyOptions: LoanManagementOption[]
  currencySelected: string
  paymentTypeOptions: LoanManagementOption[]
  rows: LoanManagementRow[]
}

export interface LoanProductInfo {
  penal: string
  des: string
  min: string
  max: string
}
