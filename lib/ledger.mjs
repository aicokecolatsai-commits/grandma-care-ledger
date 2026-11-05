export function balance(account, entries) {
  return entries.reduce((sum, entry) => {
    if (entry.date <= account.opening_date) return sum;
    if (entry.type === 'income' && entry.account_id === account.id) return sum + entry.amount;
    if (entry.type === 'expense' && entry.account_id === account.id) return sum - entry.amount;
    if (entry.type === 'transfer') {
      if (entry.account_id === account.id) return sum - entry.amount;
      if (entry.destination_id === account.id) return sum + entry.amount;
    }
    return sum;
  }, account.opening_balance);
}

export function groupByBank(accounts) {
  const groups = [
    { id: 'kingstown', name: '京城銀行', keyword: '京城', accounts: [] },
    { id: 'chb', name: '彰化銀行', keyword: '彰化', accounts: [] },
    { id: 'other', name: '其他帳戶', keyword: null, accounts: [] },
  ];
  for (const account of accounts) {
    const matching = groups.filter(group => group.keyword && account.name.includes(group.keyword));
    (matching.length === 1 ? matching[0] : groups[2]).accounts.push(account);
  }
  return groups.filter(group => group.id !== 'other' || group.accounts.length > 0);
}

export function validateEntry(entry, accounts) {
  if (!Number.isSafeInteger(entry.amount) || entry.amount <= 0) return '金額必須是大於零的整數。';
  if (!entry.description?.trim()) return '請輸入項目。';
  const source = accounts.find(account => account.id === entry.account_id);
  if (!source) return '請選擇帳戶。';
  if (!entry.date || entry.date <= source.opening_date) return '交易日期必須晚於帳戶的期初日期。';
  if (entry.type === 'transfer') {
    const destination = accounts.find(account => account.id === entry.destination_id);
    if (!destination || destination.id === source.id) return '請選擇不同的轉入帳戶。';
    if (entry.date <= destination.opening_date) return '交易日期必須晚於轉入帳戶的期初日期。';
  }
  return null;
}

export async function readAllPages(readPage, pageSize = 500) {
  const records = [];
  for (let start = 0; ; start += pageSize) {
    const { data, error } = await readPage(start, start + pageSize - 1);
    if (error) throw new Error(error.message);
    const page = data || [];
    records.push(...page);
    if (page.length < pageSize) return records;
  }
}
