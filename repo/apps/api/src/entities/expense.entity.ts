import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { PaymentMode } from './payment-mode.enum';

@Entity('expenses')
export class Expense {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column()
  category: string;

  @Column({ nullable: true })
  description?: string;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  amount: string;

  @Column({ name: 'expense_date', type: 'date' })
  expenseDate: string;

  @Column({ name: 'payment_mode', type: 'text', default: PaymentMode.CASH })
  paymentMode: PaymentMode;

  @Column({ name: 'vehicle_id', nullable: true })
  vehicleId?: string;

  @Column({ name: 'trip_id', nullable: true })
  tripId?: string;

  @Column({ name: 'paid_by', default: 'owner' })
  paidBy: 'owner' | 'driver' | 'renter';

  @Column({ name: 'legacy_expense_type', nullable: true })
  legacyExpenseType?: 'general' | 'trip';

  @Column({ name: 'driver_id', nullable: true })
  driverId?: string;

  @Column({ name: 'bill_photo', nullable: true })
  billPhoto?: string;

  @Column({ type: 'numeric', precision: 12, scale: 3, nullable: true })
  litres?: string;

  @Column({ name: 'rate_per_litre', type: 'numeric', precision: 14, scale: 2, nullable: true })
  ratePerLitre?: string;

  @Column({ type: 'numeric', precision: 12, scale: 2, nullable: true })
  odometer?: string;

  @Column({ nullable: true })
  notes?: string;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'created_by', nullable: true })
  createdBy?: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
