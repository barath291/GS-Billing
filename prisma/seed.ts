import bcrypt from 'bcryptjs';
import { PrismaClient, BillStatus } from '@prisma/client';
import { DEFAULT_COMPANY, calcBillTotals, dateOffset } from '../src/lib/calc';

const prisma = new PrismaClient();

const SAMPLE_CUSTOMERS: Array<[string, string]> = [
  ['Sri Venkateswara Papers', 'Chennai'],
  ['Meenakshi Packaging', 'Madurai'],
  ['Kaveri Print Works', 'Coimbatore'],
  ['Arun Paper Traders', 'Tiruchirappalli'],
  ['Sakthi Industries', 'Salem'],
  ['Lotus Cartons', 'Erode']
];

async function main() {
  const username = (process.env.OWNER_USERNAME || 'owner').trim();
  const password = process.env.OWNER_PASSWORD;

  if (!password || password.length < 8) {
    throw new Error('OWNER_PASSWORD environment variable (min 8 chars) is required for seeding.');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.owner.upsert({
    where: { username },
    update: { passwordHash },
    create: { username, passwordHash }
  });

  await prisma.settings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      companyName: DEFAULT_COMPANY.name,
      address: DEFAULT_COMPANY.address,
      phones: DEFAULT_COMPANY.phones,
      email: DEFAULT_COMPANY.email,
      gstin: DEFAULT_COMPANY.gstin,
      pan: DEFAULT_COMPANY.pan,
      bankName: DEFAULT_COMPANY.bank,
      accountNo: DEFAULT_COMPANY.account,
      ifsc: DEFAULT_COMPANY.ifsc,
      signatureImage: DEFAULT_COMPANY.signature,
      nextBillNo: DEFAULT_COMPANY.next,
      showGst: DEFAULT_COMPANY.showGst,
      noteText: DEFAULT_COMPANY.note,
      sampleActive: true
    }
  });

  const existingBills = await prisma.bill.count();
  if (existingBills === 0) {
    const createdCustomers = [];
    for (const [name, city] of SAMPLE_CUSTOMERS) {
      const customer = await prisma.customer.create({
        data: { name, city, gstNo: '', phone: '', isSample: true }
      });
      createdCustomers.push(customer);
    }

    const issuerJson = JSON.stringify(DEFAULT_COMPANY);
    const weights = [9400, 16500, 8200, 12400, 14800, 6500, 11000];
    const rates = [2800, 2500, 3200, 2200, 2600];
    const goodsList = ['Art Paper', 'Printed cartons', 'Paper boards'];

    for (let i = 0; i < 38; i++) {
      const customer = createdCustomers[i % createdCustomers.length];
      const billNo = 1520 - i;
      const billDate = dateOffset(-Math.floor(i * 1.6));
      const paymentMode = i % 3 === 0 ? 'UPI' : 'Cheque / RTGS';
      const status =
        i === 15
          ? BillStatus.Cancelled
          : i % 3 === 0
            ? BillStatus.Unpaid
            : BillStatus.Paid;
      const weightKg = weights[i % weights.length];
      const ratePerTon = rates[i % rates.length];

      const row = {
        gcDate: billDate,
        gc: String(8090 - i),
        from: 'Sivakasi',
        to: customer.city,
        packs: `${20 + i} Bundles`,
        goods: goodsList[i % goodsList.length],
        weight: weightKg,
        rate: ratePerTon
      };

      const totals = calcBillTotals([row], false);

      await prisma.bill.create({
        data: {
          billNo,
          billDate,
          customerId: customer.id,
          customerNameSnapshot: customer.name,
          customerCitySnapshot: customer.city,
          partyGstSnapshot: '',
          paymentMode,
          status,
          showGst: false,
          totalWeightKg: totals.totalWeightKg,
          totalFreight: totals.totalFreight,
          amountInWords: totals.amountInWords,
          issuerJson,
          isSample: true,
          items: {
            create: [
              {
                sortOrder: 0,
                gcDate: row.gcDate,
                gcNoteNo: row.gc,
                fromPlace: row.from,
                toPlace: row.to,
                packages: row.packs,
                particulars: row.goods,
                weightKg: row.weight,
                ratePerTon: row.rate,
                amount: totals.rowAmounts[0]
              }
            ]
          }
        }
      });
    }
  }

  console.log(`Seeded owner '${username}', default settings, and sample freight workspace.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
