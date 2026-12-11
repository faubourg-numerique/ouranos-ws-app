<script>
import ApiErrorAlert from "@/components/ApiErrorAlert";
import BooleanIcon from "@/components/BooleanIcon";
import BreadcrumbNav from "@/components/BreadcrumbNav";
import SpinnerAnimation from "@/components/SpinnerAnimation";

export default {
    components: {
        ApiErrorAlert,
        BooleanIcon,
        BreadcrumbNav,
        SpinnerAnimation
    },
    data() {
        return {
            error: null,
            credentials: [],
            credentialType: "Rego",
            credentialsLoading: false,
            credentialsError: null,
            destroyingCredential: false,
            generatingPolicy: false,
            deployingPolicy: false,
            policyDeployed: false,
            policyError: null
        };
    },
    computed: {
        dataServiceAccess() {
            const { workspaceId, dataServiceAccessId } = this.$route.params;
            return this.$store.getters["dataServiceAccesses/getDataServiceAccess"](workspaceId, dataServiceAccessId);
        },
        serviceType() {
            return this.credentialType === "Rego" ? "WoT" : "NGSI-LD";
        },
        deploymentDisabled() {
            return this.credentialsLoading || this.generatingPolicy || this.destroyingCredential || this.deployingPolicy ||
                (!this.credentialsError && !this.credentials.some(credential => credential.credentialType === "Rego" && credential.serviceType === "WoT"));
        }
    },
    created() {
        const workspaceId = this.$route.params.workspaceId;
        this.workspace = this.$store.getters["workspaces/getWorkspace"](workspaceId);

        this.role = this.$store.getters["roles/getRole"](this.workspace.id, this.dataServiceAccess.hasRole);
        this.dataService = this.$store.getters["dataServices/getDataService"](this.workspace.id, this.dataServiceAccess.hasDataService);

        this.breadcrumbItems = [
            {
                name: this.Utils.capitalize(this.$t("main.roles")),
                route: {
                    name: "roles.index",
                    params: {
                        workspaceId: this.workspace.id
                    }
                }
            },
            {
                name: this.role.name,
                route: {
                    name: "roles.show",
                    params: {
                        workspaceId: this.workspace.id,
                        roleId: this.role.id
                    }
                }
            },
            {
                active: true,
                name: this.Utils.capitalize(this.$t("main.data_service_access"))
            }
        ];
        void this.loadCredentials();
    },
    methods: {
        async destroyDataServiceAccess() {
            const result = await this.$swal.fire({
                title: this.$t("dialogs.data_service_access_deletion_question"),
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
                await this.$store.dispatch("dataServiceAccesses/destroyDataServiceAccess", { workspaceId: this.workspace.id, dataServiceAccess: this.dataServiceAccess });
            } catch (error) {
                this.$store.dispatch("setDisplayLoadingScreen", false);
                this.error = error;
                this.$swal.fire({
                    title: this.$t("dialogs.data_service_access_deletion_failure"),
                    icon: "error",
                    heightAuto: false
                });
                return;
            }

            this.$store.dispatch("setDisplayLoadingScreen", false);
            this.$router.push({ name: "roles.show", params: { workspaceId: this.workspace.id, roleId: this.role.id } });
        },
        async loadCredentials() {
            this.credentialsError = null;
            this.credentialsLoading = true;
            try {
                this.credentials = await this.$store.dispatch("dataServiceAccesses/fetchCredentials", {
                    workspaceId: this.workspace.id,
                    dataServiceAccessId: this.dataServiceAccess.id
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
                title: this.$t("dialogs.data_service_access_credential_deletion_question"),
                icon: "question",
                showDenyButton: true,
                confirmButtonText: this.Utils.capitalize(this.$t("main.yes")),
                denyButtonText: this.Utils.capitalize(this.$t("main.no")),
                heightAuto: false
            });
            if (!result.isConfirmed || this.destroyingCredential || this.deployingPolicy) {
                return;
            }

            this.credentialsError = null;
            this.destroyingCredential = true;
            try {
                await this.$store.dispatch("dataServiceAccesses/destroyCredential", {
                    workspaceId: this.workspace.id,
                    credentialId: credential.id
                });
                this.credentials = this.credentials.filter(item => item.id !== credential.id);
                this.policyDeployed = false;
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
                const credential = await this.$store.dispatch("dataServiceAccesses/publishDataServiceAccess", {
                    workspaceId: this.workspace.id,
                    dataServiceAccess: this.dataServiceAccess,
                    credentialType: this.credentialType,
                    serviceType: this.serviceType
                });
                const index = this.credentials.findIndex(item => item.id === credential.id);
                if (index === -1) {
                    this.credentials.push(credential);
                } else {
                    this.credentials.splice(index, 1, credential);
                }
                this.policyDeployed = false;
                this.$refs.policyDialog.close();
            } catch (error) {
                this.policyError = error;
            } finally {
                this.generatingPolicy = false;
            }
        },
        async deployPolicy() {
            if (this.deploymentDisabled) return;

            this.error = null;
            this.policyDeployed = false;
            this.deployingPolicy = true;
            try {
                await this.$store.dispatch("dataServiceAccesses/deployDataServiceAccess", {
                    workspaceId: this.workspace.id,
                    dataServiceAccessId: this.dataServiceAccess.id
                });
                this.policyDeployed = true;
            } catch (error) {
                this.error = error;
            } finally {
                this.deployingPolicy = false;
            }
        }
    }
};
</script>

<template>
    <div class="container container-small my-5">
        <BreadcrumbNav :items="breadcrumbItems" />
        <div class="card">
            <div class="card-header d-flex justify-content-between align-items-center">
                <span>{{ dataServiceAccess.id }}</span>
                <span class="d-flex gap-3">
                    <button v-if="$authorization.canPublishDataServiceAccess(workspace.id, dataServiceAccess.id)" class="btn btn-primary btn-sm" type="button" :title="$t('policy.title')" :aria-label="$t('policy.title')" :disabled="credentialsLoading || generatingPolicy || destroyingCredential || deployingPolicy" @click="openPolicyForm">
                        <i class="fa-solid fa-sync-alt" />
                    </button>
                    <button v-if="$authorization.canDeployDataServiceAccess(workspace.id, dataServiceAccess.id)" class="btn btn-primary btn-sm" type="button" :title="$t('policy.deploy')" :aria-label="$t('policy.deploy')" :aria-busy="deployingPolicy" :disabled="deploymentDisabled" @click="deployPolicy">
                        <i v-if="deployingPolicy" class="fa-solid fa-spinner fa-spin" aria-hidden="true" />
                        <i v-else class="fa-solid fa-rocket" aria-hidden="true" />
                    </button>
                    <RouterLink v-if="$authorization.canUpdateDataServiceAccess(workspace.id, dataServiceAccess.id)" :to="{ name: 'dataServiceAccesses.edit', params: { name: dataServiceAccess.id } }" class="btn btn-primary btn-sm">
                        <i class="fa-solid fa-pencil-alt" />
                    </RouterLink>
                    <button v-if="$authorization.canDestroyDataServiceAccess(workspace.id, dataServiceAccess.id)" class="btn btn-danger btn-sm" :disabled="deployingPolicy" @click="destroyDataServiceAccess">
                        <i class="fa-solid fa-trash-can" />
                    </button>
                </span>
            </div>
            <div class="card-body">
                <ApiErrorAlert v-if="error" :error="error" />
                <div v-if="policyDeployed" class="alert alert-success" role="status">{{ $t("policy.deployed") }}</div>
                <dl class="row mb-0">
                    <dt class="col-sm-4">{{ Utils.capitalize($t("main.id")) }}</dt>
                    <dd class="col-sm-8">{{ dataServiceAccess.id }}</dd>
                    <dt class="col-sm-4 mb-0">{{ Utils.capitalize($t("main.data_service")) }}</dt>
                    <dd class="col-sm-8 mb-0">
                        <RouterLink :to="{ name: 'dataServices.show', params: { dataServiceId: dataServiceAccess.hasDataService } }">{{ dataService.name || dataService.id }}</RouterLink>
                    </dd>
                    <dt class="col-sm-4">{{ Utils.capitalize($t("main.synchronized")) }}</dt>
                    <dd class="col-sm-8"><BooleanIcon :value="dataServiceAccess.synchronized" /></dd>
                </dl>
            </div>
        </div>
        <div class="card mt-4">
            <div class="card-header">{{ Utils.capitalize($t("main.data_service_access_credentials")) }}</div>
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
                                <td>{{ credential.serviceType }}</td>
                                <td class="text-end">
                                    <button v-if="$authorization.canDestroyDataServiceAccessCredential(workspace.id, credential.id)" type="button" class="btn btn-danger btn-sm" :title="$t('policy.delete_credential')" :aria-label="$t('policy.delete_credential')" :disabled="destroyingCredential || deployingPolicy" @click="destroyCredential(credential)">
                                        <i class="fa-solid fa-trash-can" />
                                    </button>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
                <div v-else-if="!credentialsError" class="alert alert-primary mb-0">{{ $t("dialogs.there_is_no_data_service_access_credential") }}</div>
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
                            <label v-for="api in ['WoT', 'NGSI-LD']" :key="api" class="d-flex align-items-center gap-2 border rounded p-2" :class="{ 'existing-credential': hasCredential(api), 'opacity-50': api !== serviceType }">
                                <input class="form-check-input flex-shrink-0 m-0" type="radio" name="service-type" :value="api" :checked="api === serviceType" :disabled="api !== serviceType">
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
