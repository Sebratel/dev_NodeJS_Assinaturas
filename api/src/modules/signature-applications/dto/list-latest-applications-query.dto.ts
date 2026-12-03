import { Transform } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsString, MaxLength } from 'class-validator';

/** Pessoas da página da lista de colaboradores, separadas por vírgula na query (`?collaboratorIds=a,b,c`). */
export class ListLatestApplicationsQueryDTO {
  @Transform(({ value }) =>
    (Array.isArray(value) ? value : String(value ?? '').split(','))
      .map((id: unknown) => String(id).trim())
      .filter(Boolean),
  )
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  collaboratorIds: string[] = [];
}
