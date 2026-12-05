<script>
import Utils from "@/classes/Utils";
import ApiErrorAlert from "@/components/ApiErrorAlert";

export default {
    components: {
        ApiErrorAlert
    },
    props: {
        dataServiceProp: {
            type: Object,
            default: null
        }
    },
    data() {
        return {
            error: null,
            update: false,
            dataService: {
                name: null,
                isDemand: false,
                isOffer: false,
                isAsynchronous: false
            },
            dataActionIds: [],
            propertyIds: []
        };
    },
    computed: {
        dataActions() {
            return this.$store.getters["dataActions/getDataActions"];
        },
        dataActionId: {
            get() {
                return this.dataActionIds[0] ?? null;
            },
            set(id) {
                this.dataActionIds = id ? [id] : [];
            }
        },
        isCommand() {
            return this.dataActions[this.dataActionId]?.name === "COMMAND";
        },
        properties() {
            if (!this.dataService.hasEntityType) {
                return [];
            }

            const properties = this.$store.getters["properties/getProperties"](this.workspace.id, this.dataService.hasEntityType);
            return Object.values(properties).filter(property => !this.isHiddenProperty(property)
                && (this.isCommand ? property.command && property.commandType === "request" : !property.command));
        },
        selectedPropertyIds() {
            const visibleIds = new Set(this.properties.map(property => property.id));
            return this.propertyIds.filter(id => visibleIds.has(id));
        }
    },
    watch: {
        "dataService.name"(name) {
            if (name === "") {
                delete this.dataService.name;
            }
        },
        isCommand(isCommand) {
            this.propertyIds = this.selectedPropertyIds;
            if (!isCommand) {
                this.dataService.isAsynchronous = false;
            }
        }
    },
    created() {
        const workspaceId = this.$route.params.workspaceId;
        this.workspace = this.$store.getters["workspaces/getWorkspace"](workspaceId);

        this.dataService.hasWorkspace = this.workspace.id;

        if (this.dataServiceProp) {
            this.update = true;
            Object.assign(this.dataService, this.dataServiceProp);

            const dataServiceActions = this.$store.getters["dataServiceActions/getDataServiceActionsByDataServiceId"](this.workspace.id, this.dataService.id);
            const dataServiceProperties = this.$store.getters["dataServiceProperties/getDataServicePropertiesByDataServiceId"](this.workspace.id, this.dataService.id);

            this.dataActionId = dataServiceActions[0]?.hasDataAction;
            dataServiceProperties.forEach(dataServiceProperty => {
                this.propertyIds.push(dataServiceProperty.hasProperty);
            });
        }

        this.types = this.$store.getters["types/getTypes"](this.workspace.id);
        if (!this.isCommand) {
            this.dataService.isAsynchronous = false;
        }
    },
    methods: {
        isHiddenProperty(property) {
            return property.name === "commands" || property.name.endsWith("-STATUS") || property.name.endsWith("-RESULT");
        },
        async storeDataService() {
            this.$store.dispatch("setDisplayLoadingScreen", true);

            try {
                this.dataService = await this.$store.dispatch("dataServices/storeDataService", { workspaceId: this.workspace.id, dataService: this.dataService });
            } catch (error) {
                this.$store.dispatch("setDisplayLoadingScreen", false);
                this.error = error;
                this.$swal.fire({
                    title: this.$t("dialogs.data_service_creation_failure"),
                    icon: "error",
                    heightAuto: false
                });
                return;
            }

            for (const dataActionId of this.dataActionIds) {
                const dataServiceAction = {
                    hasDataAction: dataActionId,
                    hasDataService: this.dataService.id,
                    hasWorkspace: this.workspace.id
                };

                try {
                    await this.$store.dispatch("dataServiceActions/storeDataServiceAction", { workspaceId: this.workspace.id, dataServiceAction });
                } catch (error) {
                    this.$store.dispatch("setDisplayLoadingScreen", false);
                    this.error = error;
                    this.$swal.fire({
                        title: this.$t("dialogs.data_service_action_creation_failure"),
                        icon: "error",
                        heightAuto: false
                    });
                    return;
                }
            }

            for (const propertyId of this.selectedPropertyIds) {
                const dataServiceProperty = {
                    hasProperty: propertyId,
                    hasDataService: this.dataService.id,
                    hasWorkspace: this.workspace.id
                };

                try {
                    await this.$store.dispatch("dataServiceProperties/storeDataServiceProperty", { workspaceId: this.workspace.id, dataServiceProperty });
                } catch (error) {
                    this.$store.dispatch("setDisplayLoadingScreen", false);
                    this.error = error;
                    this.$swal.fire({
                        title: this.$t("dialogs.data_service_property_creation_failure"),
                        icon: "error",
                        heightAuto: false
                    });
                    return;
                }
            }

            this.$store.dispatch("setDisplayLoadingScreen", false);
            this.$router.push({ name: "dataServices.show", params: { dataServiceId: this.dataService.id } });
        },
        async updateDataService() {
            this.$store.dispatch("setDisplayLoadingScreen", true);

            try {
                await this.$store.dispatch("dataServices/updateDataService", { workspaceId: this.workspace.id, dataService: this.dataService });
            } catch (error) {
                this.$store.dispatch("setDisplayLoadingScreen", false);
                this.error = error;
                this.$swal.fire({
                    title: this.$t("dialogs.data_service_update_failure"),
                    icon: "error",
                    heightAuto: false
                });
                return;
            }

            const dataServiceActions = this.$store.getters["dataServiceActions/getDataServiceActionsByDataServiceId"](this.workspace.id, this.dataService.id);
            const dataServiceProperties = this.$store.getters["dataServiceProperties/getDataServicePropertiesByDataServiceId"](this.workspace.id, this.dataService.id);

            for (const dataServiceAction of dataServiceActions) {
                try {
                    await this.$store.dispatch("dataServiceActions/destroyDataServiceAction", { workspaceId: this.workspace.id, dataServiceAction });
                } catch (error) {
                    this.$store.dispatch("setDisplayLoadingScreen", false);
                    this.error = error;
                    this.$swal.fire({
                        title: this.$t("dialogs.data_service_update_failure"),
                        icon: "error",
                        heightAuto: false
                    });
                    return;
                }
            }

            for (const dataServiceProperty of dataServiceProperties) {
                try {
                    await this.$store.dispatch("dataServiceProperties/destroyDataServiceProperty", { workspaceId: this.workspace.id, dataServiceProperty });
                } catch (error) {
                    this.$store.dispatch("setDisplayLoadingScreen", false);
                    this.error = error;
                    this.$swal.fire({
                        title: this.$t("dialogs.data_service_update_failure"),
                        icon: "error",
                        heightAuto: false
                    });
                    return;
                }
            }

            for (const dataActionId of this.dataActionIds) {
                const dataServiceAction = {
                    hasDataAction: dataActionId,
                    hasDataService: this.dataService.id,
                    hasWorkspace: this.workspace.id
                };

                try {
                    await this.$store.dispatch("dataServiceActions/storeDataServiceAction", { workspaceId: this.workspace.id, dataServiceAction });
                } catch (error) {
                    this.$store.dispatch("setDisplayLoadingScreen", false);
                    this.error = error;
                    this.$swal.fire({
                        title: this.$t("dialogs.data_service_action_creation_failure"),
                        icon: "error",
                        heightAuto: false
                    });
                    return;
                }
            }

            for (const propertyId of this.selectedPropertyIds) {
                const dataServiceProperty = {
                    hasProperty: propertyId,
                    hasDataService: this.dataService.id,
                    hasWorkspace: this.workspace.id
                };

                try {
                    await this.$store.dispatch("dataServiceProperties/storeDataServiceProperty", { workspaceId: this.workspace.id, dataServiceProperty });
                } catch (error) {
                    this.$store.dispatch("setDisplayLoadingScreen", false);
                    this.error = error;
                    this.$swal.fire({
                        title: this.$t("dialogs.data_service_property_creation_failure"),
                        icon: "error",
                        heightAuto: false
                    });
                    return;
                }
            }

            this.$store.dispatch("setDisplayLoadingScreen", false);
            this.$router.push({ name: "dataServices.show", params: { dataServiceId: this.dataService.id } });
        }
    }
};
</script>

<template>
    <ApiErrorAlert v-if="error" :error="error" />
    <form @submit.prevent="update ? updateDataService() : storeDataService()">
        <div class="mb-3">
            <label for="name" class="form-label">{{ Utils.capitalize($t("main.name")) }}</label>
            <input id="name" v-model="dataService.name" v-focus type="text" class="form-control">
        </div>
        <div class="mb-3">
            <label for="type" class="form-label">{{ Utils.capitalize($t("main.type")) }}</label>
            <select id="type" v-model="dataService.hasEntityType" class="form-select" required>
                <option v-for="_type in types" :key="_type.id" :value="_type.id">{{ _type.name }}</option>
            </select>
        </div>
        <div class="mb-3">
            <label for="data-actions" class="form-label">{{ Utils.capitalize($t("main.action")) }}</label>
            <select id="data-actions" v-model="dataActionId" class="form-select" required>
                <option v-for="dataAction in dataActions" :key="dataAction.id" :value="dataAction.id">{{ dataAction.name }}</option>
            </select>
        </div>
        <div class="mb-3">
            <label for="properties" class="form-label">{{ Utils.capitalize($t("main.properties")) }}</label>
            <select id="properties" v-model="propertyIds" class="form-select" multiple required>
                <option v-for="property in properties" :key="property.id" :value="property.id">{{ property.name }}</option>
            </select>
        </div>
        <div class="form-check mb-3">
            <input id="is-demand" v-model="dataService.isDemand" class="form-check-input" type="checkbox">
            <label for="is-demand" class="form-check-label">{{ Utils.capitalize($t("main.is_demand")) }}</label>
        </div>
        <div class="form-check mb-3">
            <input id="is-offer" v-model="dataService.isOffer" class="form-check-input" type="checkbox">
            <label for="is-offer" class="form-check-label">{{ Utils.capitalize($t("main.is_offer")) }}</label>
        </div>
        <div class="form-check mb-3" v-if="isCommand">
            <input id="is-asynchronous" v-model="dataService.isAsynchronous" class="form-check-input" type="checkbox">
            <label for="is-asynchronous" class="form-check-label">{{ Utils.capitalize($t("main.is_asynchronous")) }}</label>
        </div>
        <button type="submit" class="btn btn-primary">{{ update ? Utils.capitalize($t("main.update")) : Utils.capitalize($t("main.create")) }}</button>
    </form>
</template>
