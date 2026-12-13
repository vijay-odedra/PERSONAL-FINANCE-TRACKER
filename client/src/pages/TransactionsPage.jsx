import TransactionListPanel from '../components/TransactionListPanel';

export default function TransactionsPage() {
  return (
    <TransactionListPanel
      mode="all"
      title="Transaction History"
      subtitle="Complete ledger with search, sorting, pagination, and date or category filters."
    />
  );
}
