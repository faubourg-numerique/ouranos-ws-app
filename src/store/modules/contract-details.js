export default {
    namespaced: true,
    state() {
        return {
            contractDetails: {}
        }
    },
    getters: {
        getContractDetails(state) {
            return (workspaceId, contractId) => {
                if (!(workspaceId in state.contractDetails)) return [];
                return Object.values(state.contractDetails[workspaceId]).filter((contractDetail) => contractDetail.hasContract === contractId);
            };
        },
        getContractDetail(state) {
            return (workspaceId, contractDetailId) => {
                if (!(workspaceId in state.contractDetails)) return null;
                return state.contractDetails[workspaceId][contractDetailId];
            };
        }
    },
    mutations: {
        setContractDetails(state, { workspaceId, contractDetails }) {
            state.contractDetails[workspaceId] = Object.fromEntries(contractDetails.map(item => [item.id, item]));
        },
        setContractDetail(state, { workspaceId, contractDetail }) {
            if (!(workspaceId in state.contractDetails)) {
                state.contractDetails[workspaceId] = {};
            }
            state.contractDetails[workspaceId][contractDetail.id] = contractDetail;
        },
        removeContractDetail(state, { workspaceId, contractDetail }) {
            if (!(workspaceId in state.contractDetails)) return null;
            delete state.contractDetails[workspaceId][contractDetail.id];
        }
    },
    actions: {
        async fetchContractDetails({ commit }, workspaceId) {
            const response = await this.$api.get(`/workspace/${workspaceId}/contract-details`);
            commit("setContractDetails", { workspaceId, contractDetails: response.data });
        },
        async storeContractDetail({ commit, dispatch }, { workspaceId, contractDetail }) {
            let response;
            try {
                response = await this.$api.post(`/workspace/${workspaceId}/contract-details`, contractDetail);
            } catch (error) {
                throw error.response?.data || { title: error.message };
            }
            contractDetail = response.data;
            commit("setContractDetail", { workspaceId, contractDetail });
            await dispatch("contracts/refreshPolicyData", { workspaceId }, { root: true });
            return contractDetail;
        },
        async updateContractDetail({ commit, dispatch }, { workspaceId, contractDetail }) {
            contractDetail = JSON.parse(JSON.stringify(contractDetail));
            const contractDetailId = contractDetail.id;
            delete contractDetail.id;
            let response;
            try {
                response = await this.$api.put(`/workspace/${workspaceId}/contract-details/${contractDetailId}`, contractDetail);
            } catch (error) {
                throw error.response?.data || { title: error.message };
            }
            contractDetail = response.data;
            commit("setContractDetail", { workspaceId, contractDetail });
            await dispatch("contracts/refreshPolicyData", { workspaceId }, { root: true });
        },
        async destroyContractDetail({ commit, dispatch }, { workspaceId, contractDetail }) {
            try {
                await this.$api.delete(`/workspace/${workspaceId}/contract-details/${contractDetail.id}`);
            } catch (error) {
                throw error.response?.data || { title: error.message };
            }
            commit("removeContractDetail", { workspaceId, contractDetail });
            await dispatch("contracts/refreshPolicyData", { workspaceId }, { root: true });
        }
    }
};
