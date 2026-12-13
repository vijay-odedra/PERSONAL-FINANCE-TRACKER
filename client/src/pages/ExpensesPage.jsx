import TransactionListPanel from '../components/TransactionListPanel';

export default function ExpensesPage() {
  return (
    <TransactionListPanel
      mode="expense"
      title="Expense Management"
      subtitle="Monitor daily spending across Food, Rent, Travel, Shopping, and more."
    />
  );
}
