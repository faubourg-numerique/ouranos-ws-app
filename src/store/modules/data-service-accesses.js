export default {
    namespaced: true,
    state() {
        return {
            dataServiceAccesses: {}
        }
    },
    getters: {
        getDataServiceAccesses(state) {
            return (workspaceId, roleId) => {
                if (!(workspaceId in state.dataServiceAccesses)) return [];
                return Object.values(state.dataServiceAccesses[workspaceId]).filter(dataServiceAccess => dataServiceAccess.hasRole === roleId);
            };
        },
        getDataServiceAccess(state) {
            return (workspaceId, dataServiceAccessId) => {
                if (!(workspaceId in state.dataServiceAccesses)) return null;
                return state.dataServiceAccesses[workspaceId][dataServiceAccessId];
            };
        }
    },
    mutations: {
        setDataServiceAccesses(state, { workspaceId, dataServiceAccesses }) {
            state.dataServiceAccesses[workspaceId] = Object.fromEntries(dataServiceAccesses.map(item => [item.id, item]));
        },
        setDataServiceAccess(state, { workspaceId, dataServiceAccess }) {
            if (!(workspaceId in state.dataServiceAccesses)) {
                state.dataServiceAccesses[workspaceId] = {};
            }
            state.dataServiceAccesses[workspaceId][dataServiceAccess.id] = dataServiceAccess;
        },
        removeDataServiceAccess(state, { workspaceId, dataServiceAccess }) {
            if (!(workspaceId in state.dataServiceAccesses)) return null;
            delete state.dataServiceAccesses[workspaceId][dataServiceAccess.id];
        }
    },
    actions: {
        async fetchDataServiceAccess({ commit }, { workspaceId, dataServiceAccessId }) {
            const response = await this.$api.get(`/workspace/${workspaceId}/data-service-accesses/${dataServiceAccessId}`);
            const dataServiceAccess = response.data;
            commit("setDataServiceAccess", { workspaceId, dataServiceAccess });
        },
        async fetchDataServiceAccesses({ commit }, workspaceId) {
            const response = await this.$api.get(`/workspace/${workspaceId}/data-service-accesses`);
            commit("setDataServiceAccesses", { workspaceId, dataServiceAccesses: response.data });
        },
        async storeDataServiceAccess({ commit }, { workspaceId, dataServiceAccess }) {
            let response;
            try {
                response = await this.$api.post(`/workspace/${workspaceId}/data-service-accesses`, dataServiceAccess);
            } catch (error) {
                throw error.response.data || {};
            }
            dataServiceAccess = response.data;
            commit("setDataServiceAccess", { workspaceId, dataServiceAccess });
            return dataServiceAccess;
        },
        async updateDataServiceAccess({ commit, dispatch }, { workspaceId, dataServiceAccess }) {
            dataServiceAccess = JSON.parse(JSON.stringify(dataServiceAccess));
            const dataServiceAccessId = dataServiceAccess.id;
            delete dataServiceAccess.id;
            let response;
            try {
                response = await this.$api.put(`/workspace/${workspaceId}/data-service-accesses/${dataServiceAccessId}`, dataServiceAccess);
            } catch (error) {
                throw error.response.data || {};
            }
            dataServiceAccess = response.data;
            commit("setDataServiceAccess", { workspaceId, dataServiceAccess });
        },
        async destroyDataServiceAccess({ commit }, { workspaceId, dataServiceAccess }) {
            try {
                await this.$api.delete(`/workspace/${workspaceId}/data-service-accesses/${dataServiceAccess.id}`);
            } catch (error) {
                throw error.response.data || {};
            }
            commit("removeDataServiceAccess", { workspaceId, dataServiceAccess });
        },
        async fetchCredentials(context, { workspaceId, dataServiceAccessId }) {
            try {
                const response = await this.$api.get(`/workspace/${workspaceId}/data-service-access-credentials`, {
                    params: { hasDataServiceAccess: dataServiceAccessId }
                });
                return response.data;
            } catch (error) {
                throw error.response?.data || { title: error.message };
            }
        },
        async destroyCredential(context, { workspaceId, credentialId }) {
            try {
                await this.$api.delete(`/workspace/${workspaceId}/data-service-access-credentials/${credentialId}`);
            } catch (error) {
                throw error.response?.data || { title: error.message };
            }
        },
        async publishDataServiceAccess({ dispatch }, { workspaceId, dataServiceAccess, credentialType, serviceType }) {
            try {
                const response = await this.$api.post(`/workspace/${workspaceId}/data-service-accesses/${dataServiceAccess.id}/publish`, { credentialType, serviceType });
                return response.data;
            } catch (error) {
                throw error.response?.data || { title: error.message };
            } finally {
                if (credentialType === "Rego") {
                    await dispatch("contracts/refreshPolicyData", { workspaceId }, { root: true });
                }
            }
        },
        async deployDataServiceAccess({ dispatch }, { workspaceId, dataServiceAccessId }) {
            try {
                await this.$api.post(`/workspace/${workspaceId}/data-service-accesses/${dataServiceAccessId}/deploy`);
            } catch (error) {
                throw error.response?.data || { title: error.message };
            } finally {
                await dispatch("contracts/refreshPolicyData", { workspaceId }, { root: true });
            }
        }
    }
};
