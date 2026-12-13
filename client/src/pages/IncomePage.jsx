import TransactionListPanel from '../components/TransactionListPanel';

export default function IncomePage() {
  return (
    <TransactionListPanel
      mode="income"
      title="Income Management"
      subtitle="Track salary, freelance earnings, investments, and all incoming cashflow."
    />
  );
}
