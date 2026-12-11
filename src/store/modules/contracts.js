export default {
    namespaced: true,
    state() {
        return {
            policyError: null,
            contracts: {}
        }
    },
    getters: {
        getContracts(state) {
            return workspaceId => {
                if (!(workspaceId in state.contracts)) return [];
                return state.contracts[workspaceId];
            };
        },
        getContract(state) {
            return (workspaceId, contractId) => {
                if (!(workspaceId in state.contracts)) return null;
                return state.contracts[workspaceId][contractId];
            };
        }
    },
    mutations: {
        setPolicyError(state, error) {
            state.policyError = error;
        },
        setContracts(state, { workspaceId, contracts }) {
            state.contracts[workspaceId] = Object.fromEntries(contracts.map(item => [item.id, item]));
        },
        setContract(state, { workspaceId, contract }) {
            if (!(workspaceId in state.contracts)) {
                state.contracts[workspaceId] = {};
            }
            state.contracts[workspaceId][contract.id] = contract;
        },
        removeContract(state, { workspaceId, contract }) {
            if (!(workspaceId in state.contracts)) return null;
            delete state.contracts[workspaceId][contract.id];
        }
    },
    actions: {
        async refreshPolicyData({ dispatch }, { workspaceId, error }) {
            const requests = [
                dispatch("contractDetails/fetchContractDetails", workspaceId, { root: true }),
                dispatch("dataServiceAccesses/fetchDataServiceAccesses", workspaceId, { root: true })
            ];
            if (error) {
                requests.push(dispatch("fetchContracts", workspaceId));
            }
            // A failed refresh must not turn a completed write into a second submission.
            const results = await Promise.allSettled(requests);
            return results.find(result => result.status === "rejected")?.reason;
        },
        async handlePolicyError({ commit, dispatch, getters }, { workspaceId, error }) {
            const detail = error.details?.[0];
            if (!["applied", "partial", "unknown"].includes(detail?.operationState)) {
                return null;
            }
            const refreshError = await dispatch("refreshPolicyData", { workspaceId, error });
            commit("setPolicyError", error);
            const contractId = detail.targetType === "Contract" ? detail.targetId : (detail.targetContractId || detail.contractId);
            if (!refreshError && !(detail.targetType === "Contract" && detail.operation === "delete") && getters.getContract(workspaceId, contractId)) {
                return { name: "contracts.show", params: { workspaceId, contractId } };
            }
            return { name: "contracts.index", params: { workspaceId } };
        },
        async fetchContract({ commit }, { workspaceId, contractId }) {
            const response = await this.$api.get(`/workspace/${workspaceId}/contracts/${contractId}`);
            const contract = response.data;
            commit("setContract", { workspaceId, contract });
        },
        async fetchContracts({ commit }, workspaceId) {
            const response = await this.$api.get(`/workspace/${workspaceId}/contracts`);
            commit("setContracts", { workspaceId, contracts: response.data });
        },
        async storeContract({ commit, dispatch }, { workspaceId, contract }) {
            let response;
            try {
                response = await this.$api.post(`/workspace/${workspaceId}/contracts`, contract);
            } catch (error) {
                throw error.response?.data || { title: error.message };
            }
            contract = response.data;
            commit("setContract", { workspaceId, contract });
            await dispatch("contracts/refreshPolicyData", { workspaceId }, { root: true });
            return contract;
        },
        async updateContract({ commit, dispatch }, { workspaceId, contract }) {
            contract = JSON.parse(JSON.stringify(contract));
            const contractId = contract.id;
            delete contract.id;
            let response;
            try {
                response = await this.$api.put(`/workspace/${workspaceId}/contracts/${contractId}`, contract);
            } catch (error) {
                throw error.response?.data || { title: error.message };
            }
            contract = response.data;
            commit("setContract", { workspaceId, contract });
            await dispatch("contracts/refreshPolicyData", { workspaceId }, { root: true });
        },
        async destroyContract({ commit, dispatch }, { workspaceId, contract }) {
            try {
                await this.$api.delete(`/workspace/${workspaceId}/contracts/${contract.id}`);
            } catch (error) {
                throw error.response?.data || { title: error.message };
            }
            commit("removeContract", { workspaceId, contract });
            await dispatch("contracts/refreshPolicyData", { workspaceId }, { root: true });
        },
        async synchronizeContract({ commit }, { workspaceId, contract }) {
            try {
                await this.$api.post(`/workspace/${workspaceId}/contracts/${contract.id}/synchronize`);
            } catch (error) {
                throw error.response?.data || { title: error.message };
            }
        }
    }
};
