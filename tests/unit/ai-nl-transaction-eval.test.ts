import { describe, expect, it } from 'vitest';
import {
  parseNaturalLanguageTransaction,
  resolveRelativeDate,
} from '@/features/ai/domain/nl-transaction';

/**
 * 100-phrase Indian & International Natural-Language Transaction Evaluation Suite
 * (docs/architecture/10-ai-architecture.md §12 — target >= 90% field accuracy).
 */

interface EvalCase {
  text: string;
  type: 'income' | 'expense';
  amount: string;
  currency: string;
  date: string;
  categoryHint?: string;
}

const TODAY = '2026-12-26'; // Saturday
const YDAY = '2026-12-25';
const PARSO = '2026-12-24';

const EVAL_CASES: readonly EvalCase[] = [
  // 1-20: Indian rupees, UPI, groceries & food
  { text: 'Add an expense of ₹450 for groceries today', type: 'expense', amount: '450.0000', currency: 'INR', date: TODAY, categoryHint: 'Food' },
  { text: 'Spent Rs 320 on Swiggy dinner via UPI', type: 'expense', amount: '320.0000', currency: 'INR', date: TODAY, categoryHint: 'Food' },
  { text: 'Zomato lunch 280/- today', type: 'expense', amount: '280.0000', currency: 'INR', date: TODAY, categoryHint: 'Food' },
  { text: 'kal 150 ka chai snacks', type: 'expense', amount: '150.0000', currency: 'INR', date: YDAY, categoryHint: 'Food' },
  { text: 'aaj 650 sabzi aur milk kirana', type: 'expense', amount: '650.0000', currency: 'INR', date: TODAY, categoryHint: 'Food' },
  { text: 'Paid Rs. 1,240.50 for BigBasket groceries yesterday', type: 'expense', amount: '1240.5000', currency: 'INR', date: YDAY, categoryHint: 'Food' },
  { text: 'Blinkit order 499 via PhonePe', type: 'expense', amount: '499.0000', currency: 'INR', date: TODAY, categoryHint: 'Food' },
  { text: 'Zepto milk and bread ₹185', type: 'expense', amount: '185.0000', currency: 'INR', date: TODAY, categoryHint: 'Food' },
  { text: 'Coffee at cafe 260 by credit card', type: 'expense', amount: '260.0000', currency: 'INR', date: TODAY, categoryHint: 'Food' },
  { text: 'parso 1200 biryani dinner with friends', type: 'expense', amount: '1200.0000', currency: 'INR', date: PARSO, categoryHint: 'Food' },
  { text: 'Breakfast tiffin Rs 90 cash', type: 'expense', amount: '90.0000', currency: 'INR', date: TODAY, categoryHint: 'Food' },
  { text: 'Pizza 799/- paid via GPay yesterday', type: 'expense', amount: '799.0000', currency: 'INR', date: YDAY, categoryHint: 'Food' },
  { text: 'Bakery cake ₹550 on 2026-12-20', type: 'expense', amount: '550.0000', currency: 'INR', date: '2026-12-20', categoryHint: 'Food' },
  { text: 'Fruits 310 rupees cash', type: 'expense', amount: '310.0000', currency: 'INR', date: TODAY, categoryHint: 'Food' },
  { text: 'Instamart groceries 890 INR', type: 'expense', amount: '890.0000', currency: 'INR', date: TODAY, categoryHint: 'Food' },
  { text: 'Restaurant meal ₹1850 on 22/12/2026', type: 'expense', amount: '1850.0000', currency: 'INR', date: '2026-12-22', categoryHint: 'Food' },
  { text: 'Ice cream 140/- today', type: 'expense', amount: '140.0000', currency: 'INR', date: TODAY, categoryHint: 'Food' },
  { text: 'kal 420 burger lunch', type: 'expense', amount: '420.0000', currency: 'INR', date: YDAY, categoryHint: 'Food' },
  { text: 'Tea and snacks 65 cash', type: 'expense', amount: '65.0000', currency: 'INR', date: TODAY, categoryHint: 'Food' },
  { text: 'Paid 2.5k for monthly tiffin food', type: 'expense', amount: '2500.0000', currency: 'INR', date: TODAY, categoryHint: 'Food' },

  // 21-40: Transport & commute
  { text: 'kal 200 ka petrol', type: 'expense', amount: '200.0000', currency: 'INR', date: YDAY, categoryHint: 'Transport' },
  { text: 'Uber cab to office ₹340 today', type: 'expense', amount: '340.0000', currency: 'INR', date: TODAY, categoryHint: 'Transport' },
  { text: 'Ola auto 85 via UPI', type: 'expense', amount: '85.0000', currency: 'INR', date: TODAY, categoryHint: 'Transport' },
  { text: 'Metro card recharge Rs 500', type: 'expense', amount: '500.0000', currency: 'INR', date: TODAY, categoryHint: 'Transport' },
  { text: 'IRCTC train ticket ₹1,450 yesterday', type: 'expense', amount: '1450.0000', currency: 'INR', date: YDAY, categoryHint: 'Transport' },
  { text: 'Flight booking 6.5k on 15 Dec', type: 'expense', amount: '6500.0000', currency: 'INR', date: '2026-12-15', categoryHint: 'Transport' },
  { text: 'Rapido bike ride 75/-', type: 'expense', amount: '75.0000', currency: 'INR', date: TODAY, categoryHint: 'Transport' },
  { text: 'Diesel fuel 2100 by credit card', type: 'expense', amount: '2100.0000', currency: 'INR', date: TODAY, categoryHint: 'Transport' },
  { text: 'Parking fee ₹40 cash', type: 'expense', amount: '40.0000', currency: 'INR', date: TODAY, categoryHint: 'Transport' },
  { text: 'Toll FASTag 180 today', type: 'expense', amount: '180.0000', currency: 'INR', date: TODAY, categoryHint: 'Transport' },
  { text: 'Bus ticket 550 on 2026-12-18', type: 'expense', amount: '550.0000', currency: 'INR', date: '2026-12-18', categoryHint: 'Transport' },
  { text: 'Auto rickshaw 120 rupees', type: 'expense', amount: '120.0000', currency: 'INR', date: TODAY, categoryHint: 'Transport' },
  { text: 'Taxi to airport ₹950 yesterday', type: 'expense', amount: '950.0000', currency: 'INR', date: YDAY, categoryHint: 'Transport' },
  { text: 'Petrol refill 1000/- via Paytm', type: 'expense', amount: '1000.0000', currency: 'INR', date: TODAY, categoryHint: 'Transport' },
  { text: 'Daily commute metro 60', type: 'expense', amount: '60.0000', currency: 'INR', date: TODAY, categoryHint: 'Transport' },
  { text: '3 days ago 300 petrol', type: 'expense', amount: '300.0000', currency: 'INR', date: '2026-12-23', categoryHint: 'Transport' },
  { text: 'Cab home 275 via GPay', type: 'expense', amount: '275.0000', currency: 'INR', date: TODAY, categoryHint: 'Transport' },
  { text: 'Train ticket 720 INR', type: 'expense', amount: '720.0000', currency: 'INR', date: TODAY, categoryHint: 'Transport' },
  { text: 'Fuel 1500 debit card', type: 'expense', amount: '1500.0000', currency: 'INR', date: TODAY, categoryHint: 'Transport' },
  { text: 'parso 110 auto fare', type: 'expense', amount: '110.0000', currency: 'INR', date: PARSO, categoryHint: 'Transport' },

  // 41-60: Rent, utilities, bills & EMI
  { text: 'Paid 18000 house rent via NEFT', type: 'expense', amount: '18000.0000', currency: 'INR', date: TODAY, categoryHint: 'Rent' },
  { text: 'PG rent ₹9,500 on 01/12/2026', type: 'expense', amount: '9500.0000', currency: 'INR', date: '2026-12-01', categoryHint: 'Rent' },
  { text: 'Flat rent 22k via UPI', type: 'expense', amount: '22000.0000', currency: 'INR', date: TODAY, categoryHint: 'Rent' },
  { text: 'Society maintenance ₹2500', type: 'expense', amount: '2500.0000', currency: 'INR', date: TODAY, categoryHint: 'Rent' },
  { text: 'Electricity bill Rs 1,850 paid today', type: 'expense', amount: '1850.0000', currency: 'INR', date: TODAY, categoryHint: 'Utilities' },
  { text: 'bijli bill 2340 via PhonePe', type: 'expense', amount: '2340.0000', currency: 'INR', date: TODAY, categoryHint: 'Utilities' },
  { text: 'Airtel WiFi broadband ₹999', type: 'expense', amount: '999.0000', currency: 'INR', date: TODAY, categoryHint: 'Utilities' },
  { text: 'Jio mobile recharge 749/-', type: 'expense', amount: '749.0000', currency: 'INR', date: TODAY, categoryHint: 'Utilities' },
  { text: 'Gas cylinder 903 via UPI yesterday', type: 'expense', amount: '903.0000', currency: 'INR', date: YDAY, categoryHint: 'Utilities' },
  { text: 'Water bill ₹450', type: 'expense', amount: '450.0000', currency: 'INR', date: TODAY, categoryHint: 'Utilities' },
  { text: 'DTH recharge 350', type: 'expense', amount: '350.0000', currency: 'INR', date: TODAY, categoryHint: 'Utilities' },
  { text: 'Internet bill 1178 INR', type: 'expense', amount: '1178.0000', currency: 'INR', date: TODAY, categoryHint: 'Utilities' },
  { text: 'Home loan EMI ₹32,500 on 2026-12-05', type: 'expense', amount: '32500.0000', currency: 'INR', date: '2026-12-05', categoryHint: 'Loan & EMI' },
  { text: 'Education loan EMI 12k', type: 'expense', amount: '12000.0000', currency: 'INR', date: TODAY, categoryHint: 'Loan & EMI' },
  { text: 'Bike EMI paid 4800', type: 'expense', amount: '4800.0000', currency: 'INR', date: TODAY, categoryHint: 'Loan & EMI' },
  { text: 'Rent 15k yesterday', type: 'expense', amount: '15000.0000', currency: 'INR', date: YDAY, categoryHint: 'Rent' },
  { text: 'Mobile bill 599 via credit card', type: 'expense', amount: '599.0000', currency: 'INR', date: TODAY, categoryHint: 'Utilities' },
  { text: 'Gas bill ₹620', type: 'expense', amount: '620.0000', currency: 'INR', date: TODAY, categoryHint: 'Utilities' },
  { text: 'Broadband 825/-', type: 'expense', amount: '825.0000', currency: 'INR', date: TODAY, categoryHint: 'Utilities' },
  { text: 'Electric utility 1400 on 10 Dec', type: 'expense', amount: '1400.0000', currency: 'INR', date: '2026-12-10', categoryHint: 'Utilities' },

  // 61-80: Shopping, healthcare, education & entertainment
  { text: 'Amazon headphones ₹2,499 by credit card', type: 'expense', amount: '2499.0000', currency: 'INR', date: TODAY, categoryHint: 'Shopping' },
  { text: 'Flipkart shoes 1899 yesterday', type: 'expense', amount: '1899.0000', currency: 'INR', date: YDAY, categoryHint: 'Shopping' },
  { text: 'Myntra shirt and jeans Rs 3200', type: 'expense', amount: '3200.0000', currency: 'INR', date: TODAY, categoryHint: 'Shopping' },
  { text: 'Decathlon sports shopping 1650', type: 'expense', amount: '1650.0000', currency: 'INR', date: TODAY, categoryHint: 'Shopping' },
  { text: 'Bought earbuds ₹1,299', type: 'expense', amount: '1299.0000', currency: 'INR', date: TODAY, categoryHint: 'Shopping' },
  { text: 'Doctor consultation ₹600 cash', type: 'expense', amount: '600.0000', currency: 'INR', date: TODAY, categoryHint: 'Healthcare' },
  { text: 'Apollo pharmacy medicine 435/-', type: 'expense', amount: '435.0000', currency: 'INR', date: TODAY, categoryHint: 'Healthcare' },
  { text: 'kal 320 ki dawai', type: 'expense', amount: '320.0000', currency: 'INR', date: YDAY, categoryHint: 'Healthcare' },
  { text: 'Lab test 1800 via UPI', type: 'expense', amount: '1800.0000', currency: 'INR', date: TODAY, categoryHint: 'Healthcare' },
  { text: 'Gym membership 2000', type: 'expense', amount: '2000.0000', currency: 'INR', date: TODAY, categoryHint: 'Healthcare' },
  { text: 'Dentist checkup ₹1500 yesterday', type: 'expense', amount: '1500.0000', currency: 'INR', date: YDAY, categoryHint: 'Healthcare' },
  { text: 'Udemy course ₹449 by card', type: 'expense', amount: '449.0000', currency: 'INR', date: TODAY, categoryHint: 'Education' },
  { text: 'Bought 2 books 780 INR', type: 'expense', amount: '780.0000', currency: 'INR', date: TODAY, categoryHint: 'Education' },
  { text: 'Certification exam fee ₹8,500', type: 'expense', amount: '8500.0000', currency: 'INR', date: TODAY, categoryHint: 'Education' },
  { text: 'Stationery notebooks 240 cash', type: 'expense', amount: '240.0000', currency: 'INR', date: TODAY, categoryHint: 'Education' },
  { text: 'Netflix subscription ₹649', type: 'expense', amount: '649.0000', currency: 'INR', date: TODAY, categoryHint: 'Entertainment' },
  { text: 'BookMyShow PVR movie 920/-', type: 'expense', amount: '920.0000', currency: 'INR', date: TODAY, categoryHint: 'Entertainment' },
  { text: 'Spotify 119 via UPI', type: 'expense', amount: '119.0000', currency: 'INR', date: TODAY, categoryHint: 'Entertainment' },
  { text: 'Concert ticket 2.5k on 2026-12-19', type: 'expense', amount: '2500.0000', currency: 'INR', date: '2026-12-19', categoryHint: 'Entertainment' },
  { text: 'Gaming Steam 899 credit card', type: 'expense', amount: '899.0000', currency: 'INR', date: TODAY, categoryHint: 'Entertainment' },

  // 81-100: Income (salary, freelance, dividends) & international currencies
  { text: 'Salary 85000 credited today', type: 'income', amount: '85000.0000', currency: 'INR', date: TODAY, categoryHint: 'Salary' },
  { text: 'Received ₹1.2L salary via NEFT', type: 'income', amount: '120000.0000', currency: 'INR', date: TODAY, categoryHint: 'Salary' },
  { text: 'Monthly stipend 25k credited yesterday', type: 'income', amount: '25000.0000', currency: 'INR', date: YDAY, categoryHint: 'Salary' },
  { text: 'Got paid 15k for freelance project', type: 'income', amount: '15000.0000', currency: 'INR', date: TODAY, categoryHint: 'Freelance' },
  { text: 'Client payment ₹32,000 received via IMPS', type: 'income', amount: '32000.0000', currency: 'INR', date: TODAY, categoryHint: 'Freelance' },
  { text: 'Freelance invoice 18500 credited on 20/12/2026', type: 'income', amount: '18500.0000', currency: 'INR', date: '2026-12-20', categoryHint: 'Freelance' },
  { text: 'Dividend ₹2,400 credited', type: 'income', amount: '2400.0000', currency: 'INR', date: TODAY, categoryHint: 'Investment' },
  { text: 'Savings bank interest earned Rs 680', type: 'income', amount: '680.0000', currency: 'INR', date: TODAY, categoryHint: 'Investment' },
  { text: 'Mutual fund dividend 1350 INR', type: 'income', amount: '1350.0000', currency: 'INR', date: TODAY, categoryHint: 'Investment' },
  { text: 'Received cashback 150 via Paytm', type: 'income', amount: '150.0000', currency: 'INR', date: TODAY },
  { text: 'Bonus 40k credited yesterday', type: 'income', amount: '40000.0000', currency: 'INR', date: YDAY },
  { text: 'Refund 899 received from Amazon', type: 'income', amount: '899.0000', currency: 'INR', date: TODAY },
  { text: 'kal 5000 freelance mila', type: 'income', amount: '5000.0000', currency: 'INR', date: YDAY, categoryHint: 'Freelance' },
  { text: 'aaj 65000 salary aaya', type: 'income', amount: '65000.0000', currency: 'INR', date: TODAY, categoryHint: 'Salary' },
  { text: 'Spent $24.50 on coffee and lunch today', type: 'expense', amount: '24.5000', currency: 'USD', date: TODAY, categoryHint: 'Food' },
  { text: 'Paid USD 120 for Coursera certification', type: 'expense', amount: '120.0000', currency: 'USD', date: TODAY, categoryHint: 'Education' },
  { text: 'Received $750 freelance client payout', type: 'income', amount: '750.0000', currency: 'USD', date: TODAY, categoryHint: 'Freelance' },
  { text: 'Paid €45 for train ticket yesterday', type: 'expense', amount: '45.0000', currency: 'EUR', date: YDAY, categoryHint: 'Transport' },
  { text: 'Bought books for £32.99', type: 'expense', amount: '32.9900', currency: 'GBP', date: TODAY, categoryHint: 'Education' },
  { text: 'Paid Rs 1 lakh for annual college tuition', type: 'expense', amount: '100000.0000', currency: 'INR', date: TODAY, categoryHint: 'Education' },
];

describe('Phase 5 Natural-Language Transaction 100-Phrase Benchmark (10-ai-architecture §12)', () => {
  it('resolves relative dates cleanly across English and Hinglish phrases', () => {
    expect(resolveRelativeDate('today lunch', TODAY).date).toBe('2026-12-26');
    expect(resolveRelativeDate('kal petrol', TODAY).date).toBe('2026-12-25');
    expect(resolveRelativeDate('parso dinner', TODAY).date).toBe('2026-12-24');
    expect(resolveRelativeDate('last monday rent', TODAY).date).toBe('2026-12-21');
    expect(resolveRelativeDate('4 days ago cab', TODAY).date).toBe('2026-12-22');
  });

  it('achieves >= 90% field extraction accuracy across 100 Indian/English phrases', () => {
    expect(EVAL_CASES.length).toBe(100);

    let totalFields = 0;
    let correctFields = 0;

    for (const tc of EVAL_CASES) {
      const parsed = parseNaturalLanguageTransaction(tc.text, TODAY, 'INR');
      const expectedChecks = tc.categoryHint ? 5 : 4;
      totalFields += expectedChecks;

      if (!parsed) continue;
      if (parsed.type === tc.type) correctFields += 1;
      if (parsed.amount === tc.amount) correctFields += 1;
      if (parsed.currency === tc.currency) correctFields += 1;
      if (parsed.date === tc.date) correctFields += 1;
      if (tc.categoryHint && parsed.categoryHint === tc.categoryHint) correctFields += 1;
    }

    const accuracy = correctFields / totalFields;
    expect(accuracy).toBeGreaterThanOrEqual(0.9);
  });
});
