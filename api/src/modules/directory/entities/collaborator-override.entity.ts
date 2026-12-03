import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/**
 * O que foi digitado no sistema por cima do AD, por pessoa.
 * Em cada coluna, NULL = segue o AD; texto = vale o digitado (no celular, '' = apagado de propósito).
 */
@Entity({ name: 'collaborator_overrides' })
export class CollaboratorOverrideEntity {
  @PrimaryColumn({ name: 'collaborator_id', type: 'varchar', length: 64 })
  collaboratorId: string;

  /** Nome que sai na assinatura no lugar do nome de exibição do AD. */
  @Column({ name: 'name', type: 'varchar', length: 150, nullable: true, default: null })
  name: string | null;

  /** Celular que sai em {{celular_informado}} no lugar do celular do AD. */
  @Column({ name: 'informed_mobile', type: 'varchar', length: 20, nullable: true, default: null })
  informedMobile: string | null;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
