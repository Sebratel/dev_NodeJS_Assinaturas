import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { RequireRole } from '../auth/auth.decorators.js';
import { ApiResponseHelper } from '../../common/helpers/api-response.helper.js';
import { DirectoryService } from '../directory/directory.service.js';
import { ListCollaboratorsQueryDTO } from './dto/list-collaborators-query.dto.js';
import { UpdateCollaboratorOverridesDTO } from './dto/update-collaborator-overrides.dto.js';
import { SignaturesService } from './signatures.service.js';
import { UserRoleEnum } from '../users/types/user-role.enum.js';

@Controller('v1/collaborators')
export class CollaboratorsController {
  constructor(
    private readonly signaturesService: SignaturesService,
    private readonly directoryService: DirectoryService,
  ) {}

  @Get()
  async findAll(@Query() query: ListCollaboratorsQueryDTO) {
    const items = await this.signaturesService.listCollaborators(query);
    return ApiResponseHelper.paginate(items, query.page, query.pageSize);
  }

  /** Declarada antes de ':id' para não ser engolida por ela. */
  @Get('facets')
  async getFacets() {
    return ApiResponseHelper.ok(await this.signaturesService.getFacets());
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return ApiResponseHelper.ok(await this.signaturesService.getCollaboratorSignature(id));
  }

  /** Nome e celular digitados no painel da pessoa (por cima do AD). */
  @RequireRole(UserRoleEnum.EDITOR)
  @Patch(':id/overrides')
  async updateOverrides(@Param('id') id: string, @Body() dto: UpdateCollaboratorOverridesDTO) {
    await this.directoryService.updateOverrides(id, dto);
    return ApiResponseHelper.ok(await this.signaturesService.getCollaboratorSignature(id));
  }
}
