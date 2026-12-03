import { IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * Dados digitados no painel da pessoa, por cima do AD.
 * Campo ausente = não mexe; null = volta a seguir o AD; texto = vale o digitado.
 */
export class UpdateCollaboratorOverridesDTO {
  /** Nome que sai na assinatura. Vazio é recusado. */
  @IsOptional()
  @IsString()
  @MaxLength(150)
  name?: string | null;

  /** Celular de {{celular_informado}}. Vazio = sem celular, mesmo que o AD tenha. */
  @IsOptional()
  @IsString()
  @MaxLength(20)
  informedMobile?: string | null;
}
