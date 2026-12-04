import { IsBoolean, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

/** Rascunho de modelo para medir contra todo mundo (limite do Gmail), antes de salvar. */
export class TemplateReachDTO {
  @IsString()
  @IsNotEmpty()
  @MaxLength(30_000)
  html: string;

  /** Modelo que está sendo editado: conta também só quem já o usa. Sem ele (modelo novo), só "se fosse de todos". */
  @IsOptional()
  @IsUUID('all')
  templateId?: string | null;

  /** O rascunho vai ser o padrão: conta também quem hoje cai no padrão. */
  @IsOptional()
  @IsBoolean()
  asDefault?: boolean;
}
