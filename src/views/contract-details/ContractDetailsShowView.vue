<script>
import ApiErrorAlert from "@/components/ApiErrorAlert";
import BreadcrumbNav from "@/components/BreadcrumbNav";
import SpinnerAnimation from "@/components/SpinnerAnimation";

export default {
    components: {
        ApiErrorAlert,
        BreadcrumbNav,
        SpinnerAnimation
    },
    data() {
        return {
            error: null,
            scopeType: null,
            scopeEntity: null,
            credentials: [],
            credentialType: "Rego",
            serviceType: "WoT",
            credentialsLoading: false,
            credentialsError: null,
            destroyingCredential: false,
            generatingPolicy: false,
            policyError: null
        };
    },
    watch: {
        credentialType(credentialType) {
            if (credentialType === "ODRL" && this.serviceType === "WoT") {
                this.serviceType = "NGSI-LD";
            }
        }
    },
    async created() {
        const workspaceId = this.$route.params.workspaceId;
        this.workspace = this.$store.getters["workspaces/getWorkspace"](workspaceId);

        const contractId = this.$route.params.contractId;
        this.contract = this.$store.getters["contracts/getContract"](this.workspace.id, contractId);

        const contractDetailId = this.$route.params.contractDetailId;
        this.contractDetail = this.$store.getters["contractDetails/getContractDetail"](this.workspace.id, contractDetailId);
        const credentialsRequest = this.loadCredentials();

        const scopeTypeId = this.contractDetail.scopeType;
        if (scopeTypeId) {
            this.scopeType = this.$store.getters["types/getType"](this.workspace.id, scopeTypeId);
        }

        this.breadcrumbItems = [
            {
                name: this.Utils.capitalize(this.$t("main.contracts")),
                route: {
                    name: "contracts.index",
                    params: {
                        workspaceId: this.workspace.id
                    }
                }
            },
            {
                name: this.contract.id,
                route: {
                    name: "contracts.show",
                    params: {
                        workspaceId: this.workspace.id,
                        contractId: this.contract.id
                    }
                }
            },
            {
                active: true,
                name: this.contractDetail.id
            }
        ];

        const scopeEntityId = this.contractDetail.scopeEntity;
        if (scopeEntityId) {
            try {
                this.scopeEntity = await this.$store.dispatch("entities/showEntity", { workspaceId: this.workspace.id, entityId: scopeEntityId });
            } catch (error) {
                this.error = error;
            }
        }
        await credentialsRequest;
    },
    methods: {
        getRole(roleId) {
            return this.$store.getters["roles/getRole"](this.workspace.id, roleId);
        },
        async destroyContractDetail() {
            const result = await this.$swal.fire({
                title: this.$t("dialogs.contract_detail_deletion_question"),
                icon: "question",
                showDenyButton: true,
                confirmButtonText: this.Utils.capitalize(this.$t("main.yes")),
                denyButtonText: this.Utils.capitalize(this.$t("main.no")),
                heightAuto: false
            });
            if (!result.isConfirmed) {
                return;
            }

            this.$store.dispatch("setDisplayLoadingScreen", true);

            try {
                await this.$store.dispatch("contractDetails/destroyContractDetail", { workspaceId: this.workspace.id, contractDetail: this.contractDetail });
            } catch (error) {
                this.$store.dispatch("setDisplayLoadingScreen", false);
                this.error = error;
                this.$swal.fire({
                    title: this.$t("dialogs.contract_detail_deletion_failure"),
                    icon: "error",
                    heightAuto: false
                });
                return;
            }

            this.$store.dispatch("setDisplayLoadingScreen", false);
            this.$router.push({ name: "contracts.show", params: { workspaceId: this.workspace.id, contractId: this.contract.id } });
        },
        async loadCredentials() {
            this.credentialsError = null;
            this.credentialsLoading = true;
            try {
                this.credentials = await this.$store.dispatch("contractDetails/fetchCredentials", {
                    workspaceId: this.workspace.id,
                    contractDetailId: this.contractDetail.id
                });
            } catch (error) {
                this.credentialsError = error;
            } finally {
                this.credentialsLoading = false;
            }
        },
        async openPolicyForm() {
            this.policyError = null;
            this.$refs.policyDialog.showModal();
            await this.loadCredentials();
        },
        showCredential(credential) {
            const content = credential.serializedCredential;
            this.$swal.fire({
                titleText: this.$t("policy.view_content"),
                text: typeof content === "string" ? content : JSON.stringify(content, null, 2),
                confirmButtonText: this.$t("policy.close"),
                width: "800px",
                heightAuto: false,
                didOpen: () => {
                    const container = this.$swal.getHtmlContainer();
                    container.classList.add("font-monospace", "text-start", "overflow-auto");
                    container.style.whiteSpace = "pre";
                }
            });
        },
        async destroyCredential(credential) {
            const result = await this.$swal.fire({
                title: this.$t("dialogs.contract_detail_credential_deletion_question"),
                icon: "question",
                showDenyButton: true,
                confirmButtonText: this.Utils.capitalize(this.$t("main.yes")),
                denyButtonText: this.Utils.capitalize(this.$t("main.no")),
                heightAuto: false
            });
            if (!result.isConfirmed || this.destroyingCredential) {
                return;
            }

            this.credentialsError = null;
            this.destroyingCredential = true;
            try {
                await this.$store.dispatch("contractDetails/destroyCredential", {
                    workspaceId: this.workspace.id,
                    credentialId: credential.id
                });
                this.credentials = this.credentials.filter(item => item.id !== credential.id);
            } catch (error) {
                this.credentialsError = error;
            } finally {
                this.destroyingCredential = false;
            }
        },
        hasCredential(serviceType) {
            return this.credentials.some(credential => credential.credentialType === this.credentialType && credential.serviceType === serviceType);
        },
        cancelPolicyForm(event) {
            if (this.generatingPolicy) event.preventDefault();
        },
        async generatePolicy() {
            if (this.generatingPolicy || this.credentialsLoading) return;

            this.policyError = null;
            this.generatingPolicy = true;
            try {
                const credential = await this.$store.dispatch("contractDetails/synchronizeContractDetail", {
                    workspaceId: this.workspace.id,
                    contractDetail: this.contractDetail,
                    credentialType: this.credentialType,
                    serviceType: this.serviceType
                });
                const index = this.credentials.findIndex(item => item.id === credential.id);
                if (index === -1) {
                    this.credentials.push(credential);
                } else {
                    this.credentials.splice(index, 1, credential);
                }
                this.$refs.policyDialog.close();
            } catch (error) {
                this.policyError = error;
            } finally {
                this.generatingPolicy = false;
            }
        }
    }
};
</script>

<template>
    <div class="container container-small my-5">
        <BreadcrumbNav :items="breadcrumbItems" />
        <div class="card mb-3">
            <div class="card-header d-flex justify-content-between align-items-center">
                <span>{{ contractDetail.id }}</span>
                <span>
                    <button v-if="$authorization.canUpdateContractDetail(workspace.id, contractDetail.id)" class="btn btn-primary btn-sm" type="button" :title="$t('policy.title')" :aria-label="$t('policy.title')" :disabled="credentialsLoading || generatingPolicy || destroyingCredential" @click="openPolicyForm">
                        <i class="fa-solid fa-sync-alt" />
                    </button>
                    <RouterLink v-if="$authorization.canUpdateContractDetail(workspace.id, contractDetail.id)" :to="{ name: 'contractDetails.edit', params: { contractDetailId: contractDetail.id } }" class="btn btn-primary btn-sm ms-3">
                        <i class="fa-solid fa-pencil-alt" />
                    </RouterLink>
                    <button v-if="$authorization.canDestroyContractDetail(workspace.id, contractDetail.id)" class="btn btn-danger btn-sm ms-3" @click="destroyContractDetail">
                        <i class="fa-solid fa-trash-can" />
                    </button>
                </span>
            </div>
            <div class="card-body">
                <ApiErrorAlert v-if="error" :error="error" />
                <dl class="row mb-0">
                    <dt class="col-sm-4">{{ Utils.capitalize($t("main.role")) }}</dt>
                    <dd class="col-sm-8">
                        <RouterLink :to="{ name: 'roles.show', params: { roleId: contractDetail.hasRole } }">{{ getRole(contractDetail.hasRole).name }}</RouterLink>
                    </dd>
                    <dt class="col-sm-4">{{ Utils.capitalize($t("main.contract")) }}</dt>
                    <dd class="col-sm-8">{{ contractDetail.hasContract }}</dd>
                    <template v-if="scopeType">
                        <dt class="col-sm-4">{{ Utils.capitalize($t("main.scope_type")) }}</dt>
                        <dd class="col-sm-8">{{ scopeType.name }}</dd>
                    </template>
                    <template v-if="scopeEntity">
                        <dt class="col-sm-4">{{ Utils.capitalize($t("main.scope_entity")) }}</dt>
                        <dd class="col-sm-8">{{ scopeEntity.getId() }}<template v-if="scopeEntity.propertyExists('name')"> ({{ scopeEntity.getProperty("name") }})</template></dd>
                    </template>
                </dl>
            </div>
        </div>
        <div class="card mt-4">
            <div class="card-header">{{ Utils.capitalize($t("main.contract_detail_credentials")) }}</div>
            <div class="card-body">
                <ApiErrorAlert v-if="credentialsError" :error="credentialsError" />
                <SpinnerAnimation v-if="credentialsLoading" />
                <div v-else-if="credentials.length" class="table-responsive">
                    <table class="table align-middle mb-0">
                        <thead class="table-dark">
                            <tr>
                                <th scope="col"><span class="visually-hidden">{{ $t("policy.view_content") }}</span></th>
                                <th scope="col">{{ Utils.capitalize($t("main.type")) }}</th>
                                <th scope="col">{{ $t("policy.api") }}</th>
                                <th scope="col"><span class="visually-hidden">{{ $t("policy.delete_credential") }}</span></th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="credential in credentials" :key="credential.id">
                                <td>
                                    <button type="button" class="btn btn-light btn-sm" :title="$t('policy.view_content')" :aria-label="$t('policy.view_content')" @click="showCredential(credential)">
                                        <i class="fa-solid fa-eye" />
                                    </button>
                                </td>
                                <td>{{ credential.credentialType }}</td>
                                <td>{{ credential.serviceType || "—" }}</td>
                                <td class="text-end">
                                    <button v-if="$authorization.canDestroyContractDetailCredential(workspace.id, credential.id)" type="button" class="btn btn-danger btn-sm" :title="$t('policy.delete_credential')" :aria-label="$t('policy.delete_credential')" :disabled="destroyingCredential" @click="destroyCredential(credential)">
                                        <i class="fa-solid fa-trash-can" />
                                    </button>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
                <div v-else-if="!credentialsError" class="alert alert-primary mb-0">{{ $t("dialogs.there_is_no_contract_detail_credential") }}</div>
            </div>
        </div>
        <dialog ref="policyDialog" class="rounded border-0 shadow p-0" aria-labelledby="policy-dialog-title" @cancel="cancelPolicyForm">
            <form @submit.prevent="generatePolicy">
                <div class="modal-header p-3">
                    <h2 id="policy-dialog-title" class="modal-title h5">{{ $t("policy.title") }}</h2>
                </div>
                <div class="modal-body p-3">
                    <ApiErrorAlert v-if="policyError || credentialsError" :error="policyError || credentialsError" />
                    <SpinnerAnimation v-if="credentialsLoading" />
                    <fieldset class="mb-3" :disabled="credentialsLoading || generatingPolicy">
                        <legend class="float-none fs-6 fw-semibold mb-2">{{ $t("policy.language") }}</legend>
                        <div class="d-grid gap-2">
                            <label v-for="language in ['Rego', 'ODRL']" :key="language" class="d-flex align-items-center gap-2 border rounded p-2">
                                <input v-model="credentialType" class="form-check-input flex-shrink-0 m-0" type="radio" name="credential-type" :value="language" required>
                                <span>{{ language }}</span>
                            </label>
                        </div>
                    </fieldset>
                    <fieldset :disabled="credentialsLoading || generatingPolicy">
                        <legend class="float-none fs-6 fw-semibold mb-2">{{ $t("policy.api") }}</legend>
                        <div class="d-grid gap-2">
                            <label v-for="api in ['WoT', 'NGSI-LD']" :key="api" class="d-flex align-items-center gap-2 border rounded p-2" :class="{ 'existing-credential': hasCredential(api), 'opacity-50': credentialType === 'ODRL' && api === 'WoT' }">
                                <input v-model="serviceType" class="form-check-input flex-shrink-0 m-0" type="radio" name="service-type" :value="api" :disabled="credentialType === 'ODRL' && api === 'WoT'" required>
                                <span>
                                    {{ api }}
                                    <span v-if="hasCredential(api)" class="visually-hidden">{{ $t("policy.already_saved") }}</span>
                                </span>
                            </label>
                        </div>
                    </fieldset>
                </div>
                <div class="modal-footer gap-2 p-3">
                    <button type="button" class="btn btn-secondary" :disabled="generatingPolicy" @click="$refs.policyDialog.close()">{{ $t("policy.close") }}</button>
                    <button type="submit" class="btn btn-primary" :disabled="credentialsLoading || generatingPolicy">
                        {{ generatingPolicy ? $t("policy.generating") : $t("policy.generate") }}
                    </button>
                </div>
            </form>
        </dialog>
    </div>
</template>

<style scoped>
dialog {
    width: min(30rem, calc(100% - 2rem));
}

dialog::backdrop {
    background: rgba(0, 0, 0, 0.5);
}

.existing-credential {
    background-color: rgba(var(--bs-primary-rgb), 0.12);
    border-color: var(--bs-primary) !important;
}
</style>
